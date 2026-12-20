---
id: academic/semester-guidance
title: Seeded College, Branches and Semesters Guide
category: academic
audience: all
routes: /register, /resources, /api/academics/options
last_verified: 2026-12-16
version: 1.0.0
keywords: ips academy, branches, cse, cybersecurity, aiml, it, ece, ee, mechanical, civil, semester 1, semester 2, semester 8
---

# Branches, Semesters & IPS Academy Structure

BTech Corner currently launches with **IPS Academy, Institute of Engineering & Science, Indore** (`IPSA-IES`, Indore, Madhya Pradesh) with multi-college schema support (`colleges` -> `branches` -> `semesters` -> `subjects`).

## Seeded Engineering Branches (`branches`)
1. `CSE` — Computer Science & Engineering
2. `CSE-CYB` — CSE Cybersecurity (`CSE Cyber`)
3. `CSE-AIML` — CSE AI & ML
4. `IT` — Information Technology
5. `EC` — Electronics & Communication (`ECE`)
6. `EE` — Electrical Engineering (`EE`)
7. `ME` — Mechanical Engineering (`ME`)
8. `CE` — Civil Engineering (`CE`)

*(Admins can manage additional active branches and subject mappings in `/admin/settings`.)*

## Semesters & Cross-Branch Study Notes
- Semesters **1 through 8** are active by default (`Semester 1` – `Semester 8`; schema permits 1–12 across Academic Years 1–6).
- **First-Year Students (Semesters 1 & 2)**: Common foundational engineering subjects (Mathematics, Physics, Chemistry, Basic Electrical, Programming Fundamentals, Engineering Graphics/Mechanics) are often shared across branches via uploads marked `is_college_wide = true` (**Allow shared college-wide visibility**).
- On `/resources`, filtering by a branch automatically includes college-wide approved resources from the same college alongside branch-specific notes.
