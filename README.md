# AI Engineer Daily Learning Calendar 2027

A static, mobile-responsive, **GitHub Pages–compatible** 300-day learning calendar anchored strictly to the official **AI Engineer** roadmap from [`nilbuild/developer-roadmap`](https://github.com/nilbuild/developer-roadmap) and [`roadmap.sh/ai-engineer`](https://roadmap.sh/ai-engineer).

> **Note:** When this project was initialized, `d:\ai_calender` was empty, so this lightweight zero-build web app was created directly here with all curriculum data cleanly separated in [`data/curriculum-2027.json`](data/curriculum-2027.json) so it can run standalone or be dropped into an existing site.

## Strict Curriculum Source

- **Primary GitHub Source:** `https://github.com/nilbuild/developer-roadmap` (`roadmaps/ai-engineer/content`)
- **Official Roadmap:** `https://roadmap.sh/ai-engineer`
- **Official Nodes Included:** All **192/192** live `topic` and `subtopic` nodes in their original prerequisite order.
- **Unrelated Roadmaps Excluded:** No AI Data Scientist, Data Analyst, or ML Engineer tracks are used as curriculum sources.
- **Applied Labs & Capstones (108 days):** Clearly labeled (`Applied Lab`, `Deep Dive`, or `Capstone & Review`) and strictly scoped inside the same 12 official AI Engineer roadmap modules. Never falsely claimed as repository nodes.

## 2027 Schedule & Holiday Break Reconciliation

- **Start Date:** January 1, 2027 (`day-001`)
- **End Date:** December 31, 2027 (`day-300`)
- **Monthly Target:** 25 flexible learning days/month × 12 months = **300 learning days**
- **Holiday Break Preserved:** **January 8–18, 2027** (11 calendar days blocked, **0 learning days scheduled** during the break)
- **Transparent Reconciliation:** Blocking January 8–18 leaves **20 available days** in January 2027 (Jan 1–7 & Jan 19–31). The 5 deferred days are transparently redistributed as **+1 day each in March, May, July, August, and October** (26 days each):

| Month | Calendar Days | Target | Scheduled Learning Days | Note |
| :--- | :---: | :---: | :---: | :--- |
| January 2027 | 31 | 25 | **20** | Holiday break Jan 8–18 preserved |
| February 2027 | 28 | 25 | **25** | Standard |
| March 2027 | 31 | 25 | **26** | +1 deferred from Jan |
| April 2027 | 30 | 25 | **25** | Standard |
| May 2027 | 31 | 25 | **26** | +1 deferred from Jan |
| June 2027 | 30 | 25 | **25** | Standard |
| July 2027 | 31 | 25 | **26** | +1 deferred from Jan |
| August 2027 | 31 | 25 | **26** | +1 deferred from Jan |
| September 2027 | 30 | 25 | **25** | Standard |
| October 2027 | 31 | 25 | **26** | +1 deferred from Jan |
| November 2027 | 30 | 25 | **25** | Standard |
| December 2027 | 31 | 25 | **25** | Standard |
| **Total** | **365** | **300** | **300** | Exact 300-day total |

## Independent Daily Resources

Every day in `data/curriculum-2027.json` stores its own independent:
- `learn_resources[]` — official documentation, free courses, and open-source guides
- `youtube_resources[]` — 1 unique, verified, free, topic-specific YouTube tutorial per day (**0 duplicates across all 300 days**) with channel name, duration, and playlist link where available
- `practice_tasks[]` — focused Exercise, Implementation, and Problem-Solving drills
- `research_resources[]` + `research_prompts[]` — technical articles, papers, and real-world exploration prompts

Paid-only resources (e.g., O'Reilly books) are excluded. Partially free resources (such as metered Medium/Towards Data Science articles or courses requiring a free account) are explicitly labeled `Partially Free`.

## Features

- Expandable daily cards with independent **Learn / Watch / Practice / Research** sections and checkboxes
- Auto-calculated **daily**, **monthly**, and **yearly** progress tracking
- **Resume Next Lesson** button and status filters (Not Started / In Progress / Completed)
- Toggleable **Cards** and **Calendar Grid** views (holiday break highlighted Jan 8–18)
- Personal per-day study notes auto-saved locally
- **Export / Import JSON** progress backup and safe reset modal
- Dark & light themes, mobile responsive layout, keyboard accessibility
- Persists to `localStorage` (`ai_engineer_calendar_2027_progress_v1`)

## GitHub Pages Deployment

1. Push this folder to a GitHub repository.
2. Open **Settings → Pages → Build and deployment**.
3. Set Source to **Deploy from a branch**, select `main` and `/ (root)`.
4. Save — zero build step required!
