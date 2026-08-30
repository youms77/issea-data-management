# Demo dataset: IMDb, 5,000 movies

File: `imdb_5000_movies.csv` · 5,043 rows · 27 columns · 1.3 MB · films released 1916 to 2016.

This is the dataset the platform loads when a visitor clicks **Load the demo dataset** on the
import step, and the one every public demonstration of ISSEA Data Management runs on.

---

## Why this dataset

A demo dataset for a general-purpose statistics platform has to do three things at once, and
most well-known teaching datasets only do one.

1. **Carry all three kinds of variable.** Sixteen numeric columns (budget, gross, runtime,
   ratings, vote counts), four clean categorical columns (`color`, `language`, `country`,
   `content_rating`), and eight free-text or high-cardinality columns (`movie_title`,
   `plot_keywords`, `genres`, four cast and crew names). Without the text columns, the word
   cloud and the textual-statistics screens have nothing to show; without the low-cardinality
   categoricals, MCA and correspondence analysis have nothing to cross.
2. **Be dirty in useful ways.** It ships close to raw, on purpose. See below.
3. **Ask a question worth asking.** Not a toy classification with a known answer, but a
   genuine disagreement that the analysis has to settle.

## The question

**What separates a well-rated film from a profitable one?**

They are not the same thing, and the data says so early. Budget and gross correlate at only
r = 0.10 across the whole file: spending more is not, by itself, how a film makes money. The
number of IMDb votes correlates with the score at r = 0.41, which raises the harder question
of whether popularity causes a good rating, a good rating causes popularity, or a third thing
(a wide release) causes both. Runtime correlates with score at r = 0.26, the kind of
weak-but-real effect that only survives once genre, era and content rating are controlled for.

That is enough to carry a full analysis: describe, cross, factor, then model, and be honest
about what the model can and cannot claim.

## Known defects, deliberately kept

The cleaning steps of the platform exist to be used. The file therefore keeps every defect a
real scrape produces.

| Defect | Extent | Which step it feeds |
|---|---|---|
| Missing values | 2,700 empty cells; `gross` 17.5 %, `budget` 9.8 %, `content_rating` 6.0 % | Step 07, missing values |
| Exact duplicate rows | 45 | Step 02, overview and duplicates |
| Heavy-tailed numerics | Facebook-like counts, vote counts, gross | Step 08, outliers |
| **Budgets in local currency** | `The Host` (South Korea) reads 12.2 billion: won, not dollars. Japan, India, Hungary and Thailand are affected too | Step 08, and any budget analysis |

The currency trap is the most instructive of the four. Nothing in the file marks it: the
column is called `budget` and looks numeric and valid. An outlier detector flags those rows,
but the right treatment is not winsorization. It is realising the unit is inconsistent, then
either converting or restricting the analysis to a single currency zone. A student who
winsorizes and moves on has produced a clean-looking number that means nothing.

Two artefacts *were* removed, because they teach nothing and break every chart label:
non-breaking spaces trailing the movie titles, and a leading space on `Black and White`. The
original `movie_imdb_link` column was also dropped, since 5,043 unique URLs are not a variable
and they accounted for a fifth of the file size.

## What each module can do with it

| Module | Worked example |
|---|---|
| **Preprocessing** | All ten steps have real work: duplicates, missing values, outliers, `genres` to recode, `budget` to discretize. |
| **Univariate** | `imdb_score` is near-normal, `budget` and `gross` are strongly right-skewed, a clear contrast for the normality tests. `plot_keywords` drives the word cloud. |
| **Bivariate** | `imdb_score × content_rating` (ANOVA), `budget × gross` (correlation and regression), `country × content_rating` (chi-square). |
| **Multivariate** | PCA on the numeric block separates a scale-of-production axis from a critical-reception axis. MCA on `color`, `language`, `country`, `content_rating`. CA on any two categoricals. |
| **Modelling** | Regression on `imdb_score`; classification on a profitability indicator derived from `gross` and `budget`; count models on `num_critic_for_reviews`; clustering on the numeric block; association rules on `genres`, which is already pipe-separated. |

There is no natural time-to-event pair, so the survival module is the one screen this dataset
does not exercise.

## Provenance

Derived from the **IMDb 5000 Movie Dataset** published on Kaggle
(`chuansun76/imdb-5000-movie-dataset`), itself scraped from public IMDb pages. It is
redistributed here unmodified apart from the two cosmetic fixes and the dropped URL column
described above, for teaching and demonstration only.

## Rebuilding the file

```python
import pandas as pd

df = pd.read_csv("movie_metadata.csv")
df = df.drop(columns=["movie_imdb_link"])
for c in df.select_dtypes(include="object").columns:
    df[c] = df[c].str.replace("\xa0", " ", regex=False).str.strip()
df.to_csv("imdb_5000_movies.csv", index=False, encoding="utf-8")
```

## Registering another demo dataset

Drop the CSV in this folder and add an entry to `DEMO_DATASETS` in
[`backend/demo_datasets.py`](../demo_datasets.py): file name, bilingual label, question and
description. The import screen picks it up with no frontend change, and the row and column
counts are read from the file itself so they cannot drift out of date. The API only ever
accepts a registry key, never a path.
