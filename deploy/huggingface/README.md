---
title: ISSEA Data Management
emoji: 📊
colorFrom: indigo
colorTo: blue
sdk: docker
app_port: 7860
pinned: false
license: mit
short_description: No-code statistical analysis platform, from raw file to model
---

# ISSEA Data Management

A no-code statistical analysis platform: load a dataset, clean it, explore it
one variable at a time, then two, then in factorial space, and finally model it.

**Source code and full documentation:**
https://github.com/youms77/issea-data-management

## Using the demo

No account, no upload needed to start: the import step offers a bundled dataset
of 5,000 IMDb films, delivered raw, with real missing values, duplicates and
outliers. Every step of the platform works on it.

Files you upload are held in memory for four hours and are never written to
disk. Restarting the Space clears everything.

## About the AI assistant

The interpretation assistant runs on the project owner's API key, so it is
capped: 30 interpretations per visitor per hour, 500 per day for the whole
instance. When a cap is reached, the assistant says so and every statistical
analysis remains fully usable, since the platform computes them itself and
never asks a language model for a number.
