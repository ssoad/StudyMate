#!/usr/bin/env python3
"""
Imports the ARBS Academy study archive (~/arbsacademy-study-resources) into
StudyMate's PostgreSQL database safely & idempotently via RFC-4180 CSV COPY + UPSERT.

Usage:
  python3 scripts/import_arbs_resources.py [--source ~/arbsacademy-study-resources] [--host ssoad@10.0.0.206] [--out /tmp/arbs_seed.sql]
"""

from __future__ import annotations

import argparse
import csv
import glob
import hashlib
import io
import json
import os
import re
import subprocess
import uuid
from pathlib import Path
from typing import Any

DEFAULT_SOURCE = Path.home() / "arbsacademy-study-resources"
DEFAULT_HOST = "ssoad@10.0.0.206"
NULL_SENTINEL = "__NULL__"

# Matches ARBS zero-width steganographic watermark sequences while keeping genuine Bangla ZWNJ/ZWJ.
WATERMARK_RE = re.compile(r"\u2060[\u200b\u200c\u200d]*\u2060|\u2060|[\u200b\u200c]{4,}")


def clean_text(val: Any) -> str:
    if val is None:
        return ""
    s = str(val)
    return WATERMARK_RE.sub("", s).strip()


def clean_obj(obj: Any) -> Any:
    if isinstance(obj, str):
        return WATERMARK_RE.sub("", obj)
    if isinstance(obj, list):
        return [clean_obj(x) for x in obj]
    if isinstance(obj, dict):
        return {clean_obj(k) if isinstance(k, str) else k: clean_obj(v) for k, v in obj.items()}
    return obj


def format_size(bytes_cnt: int) -> str:
    if bytes_cnt < 1024:
        return f"{bytes_cnt} B"
    if bytes_cnt < 1024 * 1024:
        return f"{bytes_cnt / 1024:.1f} KB"
    return f"{bytes_cnt / (1024 * 1024):.1f} MB"


def det_uuid(namespace_key: str) -> str:
    return str(uuid.uuid5(uuid.NAMESPACE_DNS, f"studymate-arbs:{namespace_key}"))


def extract_year(text: str) -> int | None:
    years = re.findall(r"\b(20[0-2][0-9]|199[0-9])\b", text or "")
    if years:
        return int(years[-1])
    return None


def extract_org(title: str) -> str:
    if not title:
        return "Various"
    for sep in (" — ", " - ", ": "):
        if sep in title:
            return title.split(sep, 1)[0].strip()[:80]
    return title[:50].strip()


def make_csv_copy_block(table: str, cols: list[str], rows: list[list[Any]], on_conflict: str) -> str:
    if not rows:
        return ""
    tmp_table = f"tmp_{table}"
    buf = io.StringIO()
    writer = csv.writer(buf, lineterminator="\n", quoting=csv.QUOTE_MINIMAL)
    for row in rows:
        formatted = []
        for v in row:
            if v is None:
                formatted.append(NULL_SENTINEL)
            elif isinstance(v, bool):
                formatted.append("true" if v else "false")
            elif isinstance(v, (dict, list)):
                formatted.append(json.dumps(v, ensure_ascii=False))
            else:
                formatted.append(str(v))
        writer.writerow(formatted)

    col_list = ", ".join(cols)
    csv_payload = buf.getvalue()
    return (
        f"CREATE TEMP TABLE {tmp_table} (LIKE public.{table} INCLUDING DEFAULTS);\n"
        f"ALTER TABLE {tmp_table} DROP CONSTRAINT IF EXISTS {tmp_table}_pkey;\n"
        f"COPY {tmp_table} ({col_list}) FROM STDIN WITH (FORMAT csv, NULL '{NULL_SENTINEL}');\n"
        f"{csv_payload}"
        f"\\.\n"
        f"INSERT INTO public.{table} ({col_list}) SELECT {col_list} FROM {tmp_table} {on_conflict};\n"
        f"DROP TABLE {tmp_table};\n\n"
    )


def build_sql_seed(source_dir: Path) -> tuple[str, dict[str, int]]:
    raw = source_dir / "raw"
    if not raw.exists():
        raise FileNotFoundError(f"Expected raw archive at {raw}")

    stats: dict[str, int] = {}
    sql_parts: list[str] = ["BEGIN;\n"]

    # ------------------------------------------------------------------
    # 0. Build Verified Answer & Explanation Index across /learn, /crash, /live-exams, /exams
    # ------------------------------------------------------------------
    ans_index: dict[str, dict[str, str]] = {}
    for p in glob.glob(str(raw / "lessons" / "*" / "*.json")):
        d = json.loads(Path(p).read_text(encoding="utf-8"))
        for qid, q in (d.get("refs") or {}).get("questions", {}).items():
            if q.get("ans"):
                ans_index[qid] = {
                    "ans": clean_text(q["ans"]).lower(),
                    "exp": clean_text(q.get("explanation", "")),
                }

    for p in glob.glob(str(raw / "crash" / "bb-ad-ict" / "lessons" / "*.json")):
        d = json.loads(Path(p).read_text(encoding="utf-8"))
        for q in d.get("practice") or []:
            qid = q.get("id")
            if qid and (q.get("ans") or q.get("explanation")):
                ans_index[qid] = {
                    "ans": clean_text(q.get("ans", "")).lower(),
                    "exp": clean_text(q.get("explanation", "")),
                }

    for p in glob.glob(str(raw / "live-exams" / "papers" / "*.json")):
        d = json.loads(Path(p).read_text(encoding="utf-8"))
        for rev in d.get("review") or []:
            if isinstance(rev, dict) and rev.get("id") and (rev.get("ans") or rev.get("explanation")):
                ans_index[rev["id"]] = {
                    "ans": clean_text(rev.get("ans", "")).lower(),
                    "exp": clean_text(rev.get("explanation", "")),
                }

    for p in glob.glob(str(raw / "exams" / "papers" / "*.json")):
        d = json.loads(Path(p).read_text(encoding="utf-8"))
        for q in d.get("mcqs") or []:
            if isinstance(q, dict) and q.get("id") and (q.get("ans") or q.get("explanation")):
                ans_index[q["id"]] = {
                    "ans": clean_text(q.get("ans", "")).lower(),
                    "exp": clean_text(q.get("explanation", "")),
                }

    stats["verified_answers_indexed"] = len(ans_index)

    # ------------------------------------------------------------------
    # 1. Syllabus Tree (prep_syllabus_chapters) & lookup maps
    # ------------------------------------------------------------------
    syl_tree = json.loads((raw / "syllabus_tree.json").read_text(encoding="utf-8"))
    syl_rows = []
    mcq_to_chapter: dict[str, tuple[str, str]] = {}
    wr_to_chapter: dict[str, str] = {}
    subj_meta_counts: dict[str, tuple[int, int, str]] = {}

    for subj in syl_tree.get("subjects", []):
        s_id = str(subj.get("id", ""))
        s_name = clean_text(subj.get("subject", ""))
        s_desc = clean_text(subj.get("desc", ""))
        subj_meta_counts[s_name] = (
            int(subj.get("mcqCount", 0) or 0),
            int(subj.get("wrCount", 0) or 0),
            s_desc,
        )
        for ch_idx, ch in enumerate(subj.get("chapters", [])):
            ch_id = str(ch.get("id", f"{s_id}-{ch_idx}"))
            ch_name = clean_text(ch.get("name", ""))
            m_ids = list(ch.get("mcqIds") or [])
            w_ids = list(ch.get("wrIds") or ch.get("writtenIds") or [])
            for mid in m_ids:
                mcq_to_chapter[str(mid)] = (ch_id, ch_name)
            for wid in w_ids:
                wr_to_chapter[str(wid)] = ch_name
            syl_rows.append([
                ch_id,
                s_id,
                s_name,
                s_desc,
                ch_name,
                ch_idx,
                int(ch.get("mcqCount", len(m_ids)) or len(m_ids)),
                int(ch.get("wrCount", len(w_ids)) or len(w_ids)),
                m_ids,
                w_ids,
            ])

    stats["syllabus_chapters"] = len(syl_rows)
    sql_parts.append(
        make_csv_copy_block(
            "prep_syllabus_chapters",
            ["id", "subject_id", "subject_name", "subject_desc", "chapter_name", "order_index", "mcq_count", "written_count", "mcq_ids", "written_ids"],
            syl_rows,
            "ON CONFLICT (id) DO UPDATE SET subject_name=EXCLUDED.subject_name, subject_desc=EXCLUDED.subject_desc, chapter_name=EXCLUDED.chapter_name, order_index=EXCLUDED.order_index, mcq_count=EXCLUDED.mcq_count, written_count=EXCLUDED.written_count, mcq_ids=EXCLUDED.mcq_ids, written_ids=EXCLUDED.written_ids",
        )
    )

    # ------------------------------------------------------------------
    # 2. Prep Subjects & Lessons (/learn + bb-ad-ict crash course)
    # ------------------------------------------------------------------
    subject_rows = []
    lesson_rows = []

    course_tree = json.loads((raw / "course_tree.json").read_text(encoding="utf-8"))
    for s_idx, subj in enumerate(course_tree.get("subjects", [])):
        sid = subj["id"]
        title_en = clean_text(subj.get("en", sid))
        title_bn = clean_text(subj.get("bn", ""))
        m_cnt, w_cnt, desc = subj_meta_counts.get(title_en, (0, 0, ""))
        lessons = subj.get("lessons", [])
        subject_rows.append([
            sid,
            "learn",
            sid,
            title_en,
            title_bn,
            desc,
            s_idx,
            len(lessons),
            m_cnt,
            w_cnt,
        ])

        for l_idx, meta in enumerate(sorted(lessons, key=lambda x: (x.get("order", 0), x.get("id", "")))):
            lid = meta["id"]
            lfile = raw / "lessons" / sid / f"{lid}.json"
            if not lfile.exists():
                continue
            ldata = json.loads(lfile.read_text(encoding="utf-8"))
            refs = ldata.get("refs") or {}
            chapters = clean_obj(refs.get("chapters") or {})
            raw_qs = refs.get("questions") or {}
            linked_qs = []
            for qid, qobj in raw_qs.items():
                if not isinstance(qobj, dict):
                    continue
                v = ans_index.get(qid, {})
                linked_qs.append({
                    "id": qid,
                    "kind": qobj.get("kind", "mcq"),
                    "q": clean_text(qobj.get("q", "")),
                    "opts": clean_obj(qobj.get("opts")) if qobj.get("opts") else None,
                    "ans": clean_text(qobj.get("ans") or v.get("ans", "")).lower(),
                    "explanation": clean_text(qobj.get("explanation") or v.get("exp", "")),
                    "paper": clean_obj(qobj.get("paper") or {}),
                })

            body_bn = clean_text(ldata.get("body_bn"))
            short_bn = clean_text(ldata.get("short_bn"))
            bullets_bn = clean_text(ldata.get("bullets_bn") or ldata.get(f"work/{lid}/bullets_bn"))

            lesson_rows.append([
                lid,
                sid,
                "learn",
                clean_text(ldata.get("title_en") or meta.get("title_en") or lid),
                clean_text(ldata.get("title_bn") or meta.get("title_bn") or ""),
                int(meta.get("order", l_idx) or l_idx),
                int(meta.get("minutes", 30) or 30),
                clean_text(ldata.get("body_en")),
                body_bn,
                clean_text(ldata.get("short_en")),
                short_bn,
                clean_text(ldata.get("bullets_en")),
                bullets_bn,
                chapters,
                linked_qs,
                len(linked_qs),
                bool(body_bn or short_bn or bullets_bn),
            ])

    crash_tree_path = raw / "crash" / "bb-ad-ict" / "tree.json"
    if crash_tree_path.exists():
        ctree = json.loads(crash_tree_path.read_text(encoding="utf-8"))
        for s_idx, subj in enumerate(ctree.get("subjects", [])):
            raw_sid = subj["id"]
            sid = f"crash:{raw_sid}"
            title_en = clean_text(subj.get("en", raw_sid))
            title_bn = clean_text(subj.get("bn", ""))
            lessons = subj.get("lessons", [])
            crash_mcq_total = 0
            for l_idx, meta in enumerate(sorted(lessons, key=lambda x: (x.get("order", 0), x.get("id", "")))):
                lid = meta["id"]
                lfile = raw / "crash" / "bb-ad-ict" / "lessons" / f"{lid}.json"
                if not lfile.exists():
                    continue
                ldata = json.loads(lfile.read_text(encoding="utf-8"))
                practice = []
                for q in ldata.get("practice") or []:
                    practice.append({
                        "id": q.get("id", ""),
                        "kind": "mcq",
                        "q": clean_text(q.get("q", "")),
                        "opts": clean_obj(q.get("opts")) if q.get("opts") else None,
                        "ans": clean_text(q.get("ans", "")).lower(),
                        "explanation": clean_text(q.get("explanation", "")),
                        "paper": clean_obj(q.get("paper") or {}),
                    })
                crash_mcq_total += len(practice)
                body_bn = clean_text(ldata.get("body_bn"))
                lesson_rows.append([
                    lid,
                    sid,
                    "bb-ad-ict",
                    clean_text(ldata.get("title_en") or meta.get("title_en") or lid),
                    clean_text(ldata.get("title_bn") or meta.get("title_bn") or ""),
                    int(meta.get("order", l_idx) or l_idx),
                    int(meta.get("minutes", 20) or 20),
                    clean_text(ldata.get("body_en")),
                    body_bn,
                    "",
                    "",
                    "",
                    "",
                    {},
                    practice,
                    len(practice),
                    bool(body_bn),
                ])
            subject_rows.append([
                sid,
                "bb-ad-ict",
                raw_sid,
                title_en,
                title_bn,
                "Targeted high-yield module for Bangladesh Bank AD (ICT) exam",
                s_idx,
                len(lessons),
                crash_mcq_total,
                0,
            ])

    stats["prep_subjects"] = len(subject_rows)
    stats["prep_lessons"] = len(lesson_rows)
    sql_parts.append(
        make_csv_copy_block(
            "prep_subjects",
            ["id", "course_key", "slug", "title_en", "title_bn", "description", "order_index", "lesson_count", "mcq_count", "written_count"],
            subject_rows,
            "ON CONFLICT (id) DO UPDATE SET course_key=EXCLUDED.course_key, title_en=EXCLUDED.title_en, title_bn=EXCLUDED.title_bn, description=EXCLUDED.description, order_index=EXCLUDED.order_index, lesson_count=EXCLUDED.lesson_count, mcq_count=EXCLUDED.mcq_count, written_count=EXCLUDED.written_count",
        )
    )
    sql_parts.append(
        make_csv_copy_block(
            "prep_lessons",
            ["id", "subject_id", "course_key", "title_en", "title_bn", "order_index", "minutes", "body_en", "body_bn", "short_en", "short_bn", "bullets_en", "bullets_bn", "linked_chapters", "linked_questions", "question_count", "has_bn"],
            lesson_rows,
            "ON CONFLICT (id) DO UPDATE SET subject_id=EXCLUDED.subject_id, course_key=EXCLUDED.course_key, title_en=EXCLUDED.title_en, title_bn=EXCLUDED.title_bn, order_index=EXCLUDED.order_index, minutes=EXCLUDED.minutes, body_en=EXCLUDED.body_en, body_bn=EXCLUDED.body_bn, short_en=EXCLUDED.short_en, short_bn=EXCLUDED.short_bn, bullets_en=EXCLUDED.bullets_en, bullets_bn=EXCLUDED.bullets_bn, linked_chapters=EXCLUDED.linked_chapters, linked_questions=EXCLUDED.linked_questions, question_count=EXCLUDED.question_count, has_bn=EXCLUDED.has_bn",
        )
    )

    # ------------------------------------------------------------------
    # 3. MCQs (20,398 questions)
    # ------------------------------------------------------------------
    mcq_map: dict[str, list[Any]] = {}
    for pf in sorted(glob.glob(str(raw / "questions" / "pages" / "page_*.json"))):
        pdata = json.loads(Path(pf).read_text(encoding="utf-8"))
        for item in pdata.get("items", []):
            qid = str(item["id"])
            v = ans_index.get(qid, {})
            correct = clean_text(item.get("ans") or v.get("ans") or "").lower() or None
            explanation = clean_text(item.get("explanation") or v.get("exp") or "")
            ch_id, ch_name = mcq_to_chapter.get(qid, ("", ""))
            mcq_map[qid] = [
                qid,
                clean_text(item.get("subject") or "General ICT"),
                ch_name,
                ch_id,
                clean_text(item.get("section") or ""),
                clean_text(item.get("origin") or "exercise"),
                clean_text(item.get("q") or ""),
                clean_obj(item.get("opts") or {}),
                correct,
                explanation,
                clean_obj(item.get("sources") or []),
                clean_text(item.get("pages") or ""),
                bool(correct),
            ]
    stats["prep_mcqs"] = len(mcq_map)
    sql_parts.append(
        make_csv_copy_block(
            "prep_mcqs",
            ["id", "subject", "chapter", "chapter_id", "section", "origin", "question", "options", "correct_option", "explanation", "sources", "pages", "has_verified_answer"],
            list(mcq_map.values()),
            "ON CONFLICT (id) DO UPDATE SET subject=EXCLUDED.subject, chapter=EXCLUDED.chapter, chapter_id=EXCLUDED.chapter_id, section=EXCLUDED.section, origin=EXCLUDED.origin, question=EXCLUDED.question, options=EXCLUDED.options, correct_option=EXCLUDED.correct_option, explanation=EXCLUDED.explanation, sources=EXCLUDED.sources, pages=EXCLUDED.pages, has_verified_answer=EXCLUDED.has_verified_answer",
        )
    )

    # ------------------------------------------------------------------
    # 4. Written Practice Questions (7,283 questions)
    # ------------------------------------------------------------------
    wr_map: dict[str, list[Any]] = {}
    for pf in sorted(glob.glob(str(raw / "written" / "pages" / "page_*.json"))):
        pdata = json.loads(Path(pf).read_text(encoding="utf-8"))
        for item in pdata.get("items", []):
            qid = str(item["id"])
            ch_name = clean_text(item.get("chapter") or wr_to_chapter.get(qid, ""))
            body = clean_text(item.get("body") or "")
            ans = clean_text(item.get("answer") or "")
            wr_map[qid] = [
                qid,
                clean_text(item.get("subject") or "General ICT"),
                ch_name,
                clean_text(item.get("topic") or ""),
                clean_text(item.get("section") or ""),
                clean_text(item.get("origin") or "exam"),
                clean_text(item.get("q") or ""),
                body,
                ans,
                bool(ans or body or item.get("hasAnswer")),
            ]
    stats["prep_written_questions"] = len(wr_map)
    sql_parts.append(
        make_csv_copy_block(
            "prep_written_questions",
            ["id", "subject", "chapter", "topic", "section", "origin", "question", "body", "model_answer", "has_answer"],
            list(wr_map.values()),
            "ON CONFLICT (id) DO UPDATE SET subject=EXCLUDED.subject, chapter=EXCLUDED.chapter, topic=EXCLUDED.topic, section=EXCLUDED.section, origin=EXCLUDED.origin, question=EXCLUDED.question, body=EXCLUDED.body, model_answer=EXCLUDED.model_answer, has_answer=EXCLUDED.has_answer",
        )
    )

    # ------------------------------------------------------------------
    # 5. Exam Papers (358 Past Papers + 39 Live Mock Papers)
    # ------------------------------------------------------------------
    paper_rows: list[list[Any]] = []
    seen_keys: set[str] = set()

    exams_idx = json.loads((raw / "exams" / "index.json").read_text(encoding="utf-8"))
    for ex in exams_idx.get("exams", []):
        key = ex["key"]
        seen_keys.add(key)
        pfile = raw / "exams" / "papers" / f"{key}.json"
        mcqs_clean: list[dict[str, Any]] = []
        written_clean: list[dict[str, Any]] = []
        subjects_set: set[str] = set()
        title = clean_text(ex.get("section") or key)
        if pfile.exists():
            pdata = json.loads(Path(pfile).read_text(encoding="utf-8"))
            title = clean_text(pdata.get("name") or title)
            for q in pdata.get("mcqs") or []:
                qid = str(q.get("id", ""))
                v = ans_index.get(qid, {})
                ans = clean_text(q.get("ans") or v.get("ans") or "").lower()
                exp = clean_text(q.get("explanation") or v.get("exp") or "")
                subj = clean_text(q.get("subject") or "")
                if subj:
                    subjects_set.add(subj)
                mcqs_clean.append({
                    "id": qid,
                    "q": clean_text(q.get("q", "")),
                    "opts": clean_obj(q.get("opts") or {}),
                    "ans": ans,
                    "explanation": exp,
                    "subject": subj,
                })
            for w in pdata.get("written") or []:
                subj = clean_text(w.get("subject") or "")
                if subj:
                    subjects_set.add(subj)
                written_clean.append({
                    "id": str(w.get("id", "")),
                    "q": clean_text(w.get("q", "")),
                    "subject": subj,
                    "topic": clean_text(w.get("topic") or ""),
                })

        mcq_cnt = len(mcqs_clean) if mcqs_clean else int(ex.get("mcq", 0) or 0)
        wr_cnt = len(written_clean) if written_clean else int(ex.get("written", 0) or 0)
        dur = max(15, round(max(mcq_cnt, 20) * 0.6))
        paper_rows.append([
            key,
            "past_paper",
            title,
            extract_org(title),
            extract_year(title),
            dur,
            mcq_cnt if mcq_cnt > 0 else wr_cnt * 10,
            0.25,
            mcq_cnt,
            wr_cnt,
            sorted(subjects_set),
            mcqs_clean,
            written_clean,
            None,
            None,
        ])

    le_idx_path = raw / "live-exams" / "index.json"
    if le_idx_path.exists():
        le_idx = json.loads(le_idx_path.read_text(encoding="utf-8"))
        le_meta_by_slug: dict[str, dict[str, Any]] = {}
        for bucket in ("live", "upcoming", "past"):
            for item in le_idx.get(bucket, []):
                if item.get("slug"):
                    le_meta_by_slug[item["slug"]] = item

        for pfile in sorted(glob.glob(str(raw / "live-exams" / "papers" / "*.json"))):
            slug = Path(pfile).stem
            key = f"mock:{slug}" if slug in seen_keys else slug
            seen_keys.add(key)
            meta = le_meta_by_slug.get(slug, {})
            pdata = json.loads(Path(pfile).read_text(encoding="utf-8"))
            rev_map = {r["id"]: r for r in (pdata.get("review") or []) if isinstance(r, dict) and r.get("id")}
            mcqs_clean = []
            subjects_set = set(meta.get("subjects") or [])
            for q in pdata.get("questions") or []:
                qid = str(q.get("id", ""))
                rev = rev_map.get(qid, {})
                opts_dict = {}
                raw_opts = q.get("options") or []
                if isinstance(raw_opts, list):
                    for opt in raw_opts:
                        opts_dict[clean_text(opt.get("key", ""))] = clean_text(opt.get("text", ""))
                elif isinstance(raw_opts, dict):
                    opts_dict = clean_obj(raw_opts)
                ans = clean_text(rev.get("ans") or ans_index.get(qid, {}).get("ans", "")).lower()
                exp = clean_text(rev.get("explanation") or ans_index.get(qid, {}).get("exp", ""))
                subj = clean_text(rev.get("subject") or "")
                if subj:
                    subjects_set.add(subj)
                mcqs_clean.append({
                    "id": qid,
                    "q": clean_text(q.get("q", "")),
                    "opts": opts_dict,
                    "ans": ans,
                    "explanation": exp,
                    "subject": subj,
                })
            title = clean_text(meta.get("title") or pdata.get("exam", {}).get("title") or slug.replace("-", " ").title())
            dur = int(meta.get("duration_min") or pdata.get("exam", {}).get("duration_min") or max(20, len(mcqs_clean) // 2))
            max_m = int(meta.get("max_marks") or len(mcqs_clean) or 100)
            neg = float(meta.get("neg_mark") or pdata.get("exam", {}).get("neg_mark") or 0.25)
            starts_at = meta.get("starts_at") or pdata.get("exam", {}).get("starts_at")
            ends_at = meta.get("ends_at") or pdata.get("exam", {}).get("ends_at")
            paper_rows.append([
                key,
                "live_mock",
                title,
                "StudyMate Mock Arena",
                extract_year(title) or 2026,
                dur,
                max_m,
                neg,
                len(mcqs_clean),
                0,
                sorted(subjects_set),
                mcqs_clean,
                [],
                starts_at,
                ends_at,
            ])

    stats["prep_exam_papers"] = len(paper_rows)
    sql_parts.append(
        make_csv_copy_block(
            "prep_exam_papers",
            ["paper_key", "source_kind", "title", "organization", "year", "duration_minutes", "max_marks", "negative_mark", "mcq_count", "written_count", "subjects", "mcqs", "written", "starts_at", "ends_at"],
            paper_rows,
            "ON CONFLICT (paper_key) DO UPDATE SET source_kind=EXCLUDED.source_kind, title=EXCLUDED.title, organization=EXCLUDED.organization, year=EXCLUDED.year, duration_minutes=EXCLUDED.duration_minutes, max_marks=EXCLUDED.max_marks, negative_mark=EXCLUDED.negative_mark, mcq_count=EXCLUDED.mcq_count, written_count=EXCLUDED.written_count, subjects=EXCLUDED.subjects, mcqs=EXCLUDED.mcqs, written=EXCLUDED.written, starts_at=EXCLUDED.starts_at, ends_at=EXCLUDED.ends_at",
        )
    )

    # ------------------------------------------------------------------
    # 6. Viva Categories & Cards (9 categories, 250 cards)
    # ------------------------------------------------------------------
    viva_idx = json.loads((raw / "viva" / "index.json").read_text(encoding="utf-8"))
    viva_cat_rows = []
    for idx, cat in enumerate(viva_idx.get("categories", [])):
        viva_cat_rows.append([
            cat["key"],
            clean_text(cat.get("name_en", cat["key"])),
            clean_text(cat.get("name_bn", "")),
            int(cat.get("total", 0) or 0),
            idx,
        ])
    viva_card_rows = []
    for idx, cf in enumerate(sorted(glob.glob(str(raw / "viva" / "cards" / "*.json")))):
        c = json.loads(Path(cf).read_text(encoding="utf-8"))
        viva_card_rows.append([
            c["id"],
            c["category"],
            clean_text(c.get("difficulty") or "medium"),
            clean_obj(c.get("posts") or []),
            clean_text(c.get("q_en", "")),
            clean_text(c.get("q_bn", "")),
            clean_text(c.get("a_en", "")),
            clean_text(c.get("a_bn", "")),
            clean_text(c.get("tip_en", "")),
            clean_text(c.get("tip_bn", "")),
            clean_obj(c.get("followups") or []),
            clean_obj(c.get("sources") or []),
            idx,
        ])
    stats["prep_viva_categories"] = len(viva_cat_rows)
    stats["prep_viva_cards"] = len(viva_card_rows)
    sql_parts.append(
        make_csv_copy_block(
            "prep_viva_categories",
            ["key", "name_en", "name_bn", "total_count", "order_index"],
            viva_cat_rows,
            "ON CONFLICT (key) DO UPDATE SET name_en=EXCLUDED.name_en, name_bn=EXCLUDED.name_bn, total_count=EXCLUDED.total_count, order_index=EXCLUDED.order_index",
        )
    )
    sql_parts.append(
        make_csv_copy_block(
            "prep_viva_cards",
            ["id", "category_key", "difficulty", "posts", "q_en", "q_bn", "a_en", "a_bn", "tip_en", "tip_bn", "followups", "sources", "order_index"],
            viva_card_rows,
            "ON CONFLICT (id) DO UPDATE SET category_key=EXCLUDED.category_key, difficulty=EXCLUDED.difficulty, posts=EXCLUDED.posts, q_en=EXCLUDED.q_en, q_bn=EXCLUDED.q_bn, a_en=EXCLUDED.a_en, a_bn=EXCLUDED.a_bn, tip_en=EXCLUDED.tip_en, tip_bn=EXCLUDED.tip_bn, followups=EXCLUDED.followups, sources=EXCLUDED.sources, order_index=EXCLUDED.order_index",
        )
    )

    # ------------------------------------------------------------------
    # 7. Daily News Digests (28 PDFs + WebP covers)
    # ------------------------------------------------------------------
    dig_idx = json.loads((raw / "news-magazine" / "digests.json").read_text(encoding="utf-8"))
    dig_rows = []
    for d in dig_idx.get("digests", []):
        dt = d["date"]
        sz = int(d.get("size", 0) or 0)
        dig_rows.append([
            dt,
            f"Daily ICT & Current Affairs Digest ({dt})",
            int(d.get("pages", 0) or 0),
            sz,
            format_size(sz),
            f"/api/storage/files/prep/digests/{dt}/ARBS-HotNews-{dt}.pdf",
            f"/api/storage/files/prep/digests/{dt}/cover.webp",
            d.get("uploaded_at") or f"{dt}T06:00:00Z",
        ])
    stats["prep_digests"] = len(dig_rows)
    sql_parts.append(
        make_csv_copy_block(
            "prep_digests",
            ["digest_date", "title", "pages", "file_size", "file_size_label", "pdf_url", "cover_url", "uploaded_at"],
            dig_rows,
            "ON CONFLICT (digest_date) DO UPDATE SET title=EXCLUDED.title, pages=EXCLUDED.pages, file_size=EXCLUDED.file_size, file_size_label=EXCLUDED.file_size_label, pdf_url=EXCLUDED.pdf_url, cover_url=EXCLUDED.cover_url, uploaded_at=EXCLUDED.uploaded_at",
        )
    )

    # ------------------------------------------------------------------
    # 8. Job Circulars (95 circulars + local PDF notices)
    # ------------------------------------------------------------------
    local_pdfs_dir = source_dir / "circulars" / "pdfs"
    circ_rows = []
    for cf in sorted(glob.glob(str(raw / "circulars" / "items" / "*.json"))):
        c = json.loads(Path(cf).read_text(encoding="utf-8"))
        cslug = c.get("circular_slug") or Path(cf).stem
        org = c.get("org") if isinstance(c.get("org"), dict) else {}
        post = c.get("post") if isinstance(c.get("post"), dict) else {}
        now_obj = c.get("now") if isinstance(c.get("now"), dict) else {}
        status_obj = c.get("status") if isinstance(c.get("status"), dict) else {}
        meta = c.get("meta") if isinstance(c.get("meta"), dict) else {}

        timeline_cleaned = []
        pdf_files = []
        for t in c.get("timeline") or []:
            t_copy = clean_obj(dict(t))
            t_files = []
            for tf in t.get("files") or []:
                u = tf.get("url") or ""
                basename = Path(u.split("?")[0]).name if u else ""
                local_name = f"{cslug}__{basename}" if basename else ""
                local_url = None
                if local_name and (local_pdfs_dir / local_name).exists():
                    local_url = f"/api/storage/files/prep/circulars/pdfs/{local_name}"
                file_entry = {
                    "label": clean_text(tf.get("label") or basename or "Notice PDF"),
                    "url": local_url or tf.get("source") or u,
                    "source": tf.get("source") or u,
                    "is_local": bool(local_url),
                }
                t_files.append(file_entry)
                if file_entry["url"]:
                    pdf_files.append(file_entry)
            t_copy["files"] = t_files
            timeline_cleaned.append(t_copy)

        vac_raw = post.get("vacancies")
        vac_str = str(vac_raw) if vac_raw is not None else clean_text(post.get("split") or "")

        circ_rows.append([
            cslug,
            clean_text(c.get("title") or cslug),
            clean_text(org.get("name") or ""),
            clean_text(org.get("full_name") or ""),
            clean_text(org.get("sector") or "govt"),
            clean_text(org.get("initials") or ""),
            clean_text(c.get("grade") or post.get("grade") or ""),
            clean_text(c.get("bucket") or ""),
            vac_str,
            bool(c.get("open", False)),
            clean_text(now_obj.get("title") or status_obj.get("headline") or ""),
            clean_text(now_obj.get("tone") or status_obj.get("tone") or "idle"),
            now_obj.get("end") or status_obj.get("big_end") or None,
            meta.get("published") or None,
            clean_text(c.get("summary") or ""),
            clean_obj(c.get("facts") or []),
            clean_obj(c.get("eligibility") or {}),
            clean_obj(c.get("apply") or {}),
            timeline_cleaned,
            pdf_files,
        ])

    stats["prep_job_circulars"] = len(circ_rows)
    sql_parts.append(
        make_csv_copy_block(
            "prep_job_circulars",
            ["slug", "title", "org_name", "org_full_name", "org_sector", "org_initials", "grade", "bucket", "vacancies", "is_open", "status_title", "status_tone", "deadline_at", "published_at", "summary", "facts", "eligibility", "apply_info", "timeline", "pdf_files"],
            circ_rows,
            "ON CONFLICT (slug) DO UPDATE SET title=EXCLUDED.title, org_name=EXCLUDED.org_name, org_full_name=EXCLUDED.org_full_name, org_sector=EXCLUDED.org_sector, org_initials=EXCLUDED.org_initials, grade=EXCLUDED.grade, bucket=EXCLUDED.bucket, vacancies=EXCLUDED.vacancies, is_open=EXCLUDED.is_open, status_title=EXCLUDED.status_title, status_tone=EXCLUDED.status_tone, deadline_at=EXCLUDED.deadline_at, published_at=EXCLUDED.published_at, summary=EXCLUDED.summary, facts=EXCLUDED.facts, eligibility=EXCLUDED.eligibility, apply_info=EXCLUDED.apply_info, timeline=EXCLUDED.timeline, pdf_files=EXCLUDED.pdf_files",
        )
    )

    # ------------------------------------------------------------------
    # 9. Import all 21 Official ARBS Study Plans into study_plans + study_plan_days
    # ------------------------------------------------------------------
    plans_idx = json.loads((raw / "plans" / "index.json").read_text(encoding="utf-8"))
    plan_rows = []
    plan_day_rows = []
    arbs_plan_ids: list[str] = []

    for post in plans_idx.get("posts", []):
        key = post["key"]
        plan_uuid = det_uuid(f"plan:{key}")
        arbs_plan_ids.append(plan_uuid)
        post_file = raw / "plans" / "posts" / f"{key}.json"
        post_data = json.loads(post_file.read_text(encoding="utf-8")) if post_file.exists() else {}

        title_en = clean_text(post_data.get("title_en") or post.get("title_en") or key)
        lane = clean_text(post_data.get("lane") or post.get("lane") or "")
        total_days = int(post_data.get("totalDays") or post.get("days") or 0)
        hours_day = post_data.get("hoursPerDay") or "-"
        mock_fmt = clean_text((post_data.get("mock") or post.get("mock") or {}).get("format") or "")
        phases = post_data.get("phases") or post.get("phases") or []
        phase_str = " | ".join(
            f"P{ph.get('phase')}: {clean_text(ph.get('title_en'))} ({ph.get('days')}d)"
            for ph in phases
        )
        desc = f"{lane} Track · {total_days} days (~{hours_day}h/day)\nMock Pattern: {mock_fmt}\nPhases: {phase_str}"
        title = (f"{lane}: {title_en}" if lane and lane not in title_en else title_en)[:120]

        share_code = f"arbs{hashlib.md5(key.encode()).hexdigest()[:6]}"
        plan_rows.append([
            plan_uuid,
            None,
            title,
            desc[:4000],
            "public",
            True,
            share_code,
            None,
            False,
        ])

        days_dir = raw / "plans" / "days" / key
        if days_dir.exists() and any(days_dir.glob("day_*.json")):
            day_records = [json.loads(df.read_text(encoding="utf-8")) for df in sorted(days_dir.glob("day_*.json"))]
        else:
            day_records = post_data.get("days") or []

        phase_names = {ph.get("phase"): clean_text(ph.get("title_en")) for ph in phases}

        for d in day_records:
            d_num = max(1, min(3650, int(d.get("day", 1) or 1)))
            week_num = max(1, min(520, ((d_num - 1) // 7) + 1))
            ph_num = d.get("phase", 1)
            ph_label = (f"Phase {ph_num}: {phase_names.get(ph_num, '')}".strip(": "))[:120]
            subj = clean_text(d.get("subject") or "")[:200]
            topics = [clean_text(t) for t in (d.get("topics") or [])]
            module = (", ".join(topics) if topics else subj)[:200]
            mins = int(d.get("minutes", 120) or 120)
            hours = round(max(0.5, min(24.0, mins / 60.0)), 1)

            sitting_lines = []
            mcq_t = 0
            wr_t = 0
            sources_set = []
            for sit in d.get("sittings") or []:
                s_title = clean_text(sit.get("title_en") or sit.get("kind") or "Sitting")
                blocks_txt = []
                for blk in sit.get("blocks") or []:
                    b_kind = blk.get("kind", "")
                    b_mins = blk.get("minutes", 0)
                    if b_kind == "lesson":
                        lid = blk.get("lessonId", "")
                        if lid:
                            sources_set.append(lid)
                        blocks_txt.append(f"Read {lid} ({clean_text(blk.get('partTitle_en') or blk.get('chapterName'))}, {b_mins}m)")
                    elif b_kind in ("mcq", "practice"):
                        cnt = int(blk.get("count", 15) or 15)
                        mcq_t += cnt
                        blocks_txt.append(f"{cnt} MCQs: {clean_text(blk.get('chapterName') or blk.get('subject'))}")
                    elif b_kind == "written":
                        cnt = int(blk.get("count", 5) or 5)
                        wr_t += cnt
                        blocks_txt.append(f"{cnt} Written: {clean_text(blk.get('chapterName') or blk.get('subject'))}")
                    else:
                        blocks_txt.append(clean_text(blk.get("title_en") or blk.get("chapterName") or b_kind))
                line = f"S{sit.get('n', '')}: {s_title}"
                if blocks_txt:
                    line += " -> " + "; ".join(blocks_txt[:4])
                sitting_lines.append(line)

            detailed = "\n".join(sitting_lines)[:4000]
            checklist = "\n".join(f"- {x}" for x in sitting_lines)[:4000]
            deliverable = (f"Complete Day {d_num}: {module}" if module else f"Complete Day {d_num} sittings")[:2000]
            source_str = ", ".join(dict.fromkeys(sources_set))[:1000]

            plan_day_rows.append([
                det_uuid(f"plan:{key}:day:{d_num}"),
                plan_uuid,
                week_num,
                d_num,
                ph_label,
                subj or "General",
                module,
                detailed,
                hours,
                mcq_t,
                wr_t,
                0,
                checklist,
                deliverable,
                source_str,
            ])

    stats["study_plans"] = len(plan_rows)
    stats["study_plan_days"] = len(plan_day_rows)

    # Note: remove old days for these ARBS official plan UUIDs before inserting cleanly (keeps non-ARBS plans untouched!)
    if arbs_plan_ids:
        uuid_list = ", ".join(f"'{u}'::uuid" for u in arbs_plan_ids)
        sql_parts.append(f"DELETE FROM public.study_plan_days WHERE plan_id IN ({uuid_list});\n")

    sql_parts.append(
        make_csv_copy_block(
            "study_plans",
            ["id", "owner_id", "title", "description", "visibility", "is_official", "share_code", "copied_from", "legacy_import"],
            plan_rows,
            "ON CONFLICT (id) DO UPDATE SET title=EXCLUDED.title, description=EXCLUDED.description, visibility=EXCLUDED.visibility, is_official=EXCLUDED.is_official",
        )
    )
    sql_parts.append(
        make_csv_copy_block(
            "study_plan_days",
            ["id", "plan_id", "week", "day", "phase", "subject", "module", "detailed_topics", "hours", "mcq_target", "written_target", "pyq_target", "practice_checklist", "daily_deliverable", "source"],
            plan_day_rows,
            "ON CONFLICT (id) DO UPDATE SET week=EXCLUDED.week, day=EXCLUDED.day, phase=EXCLUDED.phase, subject=EXCLUDED.subject, module=EXCLUDED.module, detailed_topics=EXCLUDED.detailed_topics, hours=EXCLUDED.hours, mcq_target=EXCLUDED.mcq_target, written_target=EXCLUDED.written_target, pyq_target=EXCLUDED.pyq_target, practice_checklist=EXCLUDED.practice_checklist, daily_deliverable=EXCLUDED.daily_deliverable, source=EXCLUDED.source",
        )
    )

    sql_parts.append("COMMIT;\nNOTIFY pgrst, 'reload schema';\n")
    return "".join(sql_parts), stats


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--source", type=Path, default=DEFAULT_SOURCE)
    parser.add_argument("--host", type=str, default=DEFAULT_HOST)
    parser.add_argument("--out", type=Path, default=Path("/tmp/studymate_arbs_seed.sql"))
    parser.add_argument("--skip-apply", action="store_true")
    args = parser.parse_args()

    print(f"Building SQL seed from {args.source} ...")
    sql_text, stats = build_sql_seed(args.source)
    args.out.write_text(sql_text, encoding="utf-8")
    print(f"Wrote {args.out} ({args.out.stat().st_size / (1024*1024):.2f} MB)")
    for k, v in stats.items():
        print(f"  - {k}: {v}")

    if not args.skip_apply:
        print(f"Applying seed directly to PostgreSQL on {args.host} ...")
        with open(args.out, "rb") as f:
            proc = subprocess.run(
                ["ssh", args.host, "docker exec -i study-mate-db psql -v ON_ERROR_STOP=1 -U postgres -d studymate"],
                stdin=f,
                capture_output=True,
            )
        if proc.returncode != 0:
            print("ERROR applying seed:")
            print(proc.stdout.decode("utf-8", errors="replace")[-2000:])
            print(proc.stderr.decode("utf-8", errors="replace")[-2000:])
            return proc.returncode
        print("PostgreSQL seed applied successfully!")
        print(proc.stdout.decode("utf-8", errors="replace")[-1000:])
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
