---
id: website/homepage
title: Homepage Sections and Live Stats
category: website
audience: all
routes: /
last_verified: 2026-12-16
version: 1.0.0
keywords: homepage, home page, hero, stats, latest resources, testimonials, bento, how it works
---

# BTech Corner — Homepage (`/`)

The Homepage uses server-rendered live Supabase data (`dynamic = 'force-dynamic'`) styled in BTech Corner's Liquid Glass visual design over an animated wave backdrop.

## Sections on `/`
1. **Hero Section**: Headline *"Your Campus. Your Community. Your Corner."* with `Explore Resources` (`/resources`), `Join BTech Corner` (`/register`), and the right-side animated `BTECH CORNER` typography identity.
2. **Genuine Platform Statistics (`StatsSection`)**: Displays real counts fetched from PostgreSQL RPC `get_public_platform_stats()` (`approved_resources_count`, `verified_students_count`, `active_colleges_count`, `resource_categories_count`). Never shows fabricated figures.
3. **Latest Approved Resources (`LatestResourcesSection`)**: Up to 6 recently approved uploads via `get_public_approved_resources(6)` linking directly to `/resources/<id>`.
4. **Bento Features & About (`BentoFeaturesSection`, `AboutSection`)**: Highlights Study Resources, Community Discussions, Bookmarks, AI Study Assistant, and peer contributions.
5. **Academic Categories (`CategoriesSection`)**: Lists all 8 academic categories (`ACADEMIC_CATEGORIES`) linking to `/resources?category=<slug>`.
6. **How It Works, Contributors Showcase & Community Intro**: Explains sign up -> upload (`pending_review`) -> moderation approval -> peer discovery, highlights featured contributors, and previews branch discussions.
7. **AI Study Assistant Section (`AISection`)**: Introduces SHREE AI and links to `/ai-assistant`.
8. **Testimonials Policy**: `getRealTestimonials()` only displays real verified testimonials when present; if none exist, no fake testimonials are fabricated or shown.
