# Role-specific résumés

Each role in `content.py` produces a one-page PDF, an editable Word document and a plain-text extraction from the PDF. The ZIP contains all 15 files. The software and data engineering PDF also supplies the site's two download links through `public/resume.pdf`.

## Rebuilding

Run `python3 -B resumes/targeted/build.py` from the repository root. To inspect the HTML, both PDF proofs and the text without changing the download or application files, append `--preview /tmp/dayam-review`.

- Install Python 3 with `python-docx==1.2.0`, the site's npm dependencies including Playwright, Google Chrome, LibreOffice Writer and Poppler utilities. Set `CHROME_PATH` if Chrome is outside `/usr/bin/google-chrome`.
- The PDF uses the local Noto TrueType fonts and print CSS from [the reference template](../design-1-systems-architect.html). The Word version uses Calibri or its metric-compatible substitute Carlito.
- Edit the text in `content.py`. The renderer adjusts spacing to keep the same body type size and page coverage across versions. The reference PDF in `resumes/output/` stays untouched.
- Before replacing the outputs, the builder checks page size, margins, PDF tagging, link targets, project count, word count, and text order against the editable source. It also checks a PDF export of each Word file with LibreOffice. Fonts and printer settings can affect pagination in Word.

## Evidence for tailoring

- The [Coquí rover](../../src/content/projects/autonomous-ugv-coqui-survey/index.mdx) uses separate measures for simulated navigation trials, frog matches and camera flags. The [paired surveys](https://github.com/ukn0wdawae/ugv_ws/blob/main/tests/sim/reports/full_survey_comparison.md) used one fixed layout per world. The [outdoor image benchmark](https://github.com/ukn0wdawae/ugv_ws/blob/main/offroad_traversability_ml/reports/edge_benchmark/benchmark_report.md) and [Gazebo validation](https://github.com/ukn0wdawae/ugv_ws/blob/main/offroad_traversability_ml/reports/sim_adaptation/sim_adaptation_report.md) used different model checkpoints.
- SiMPore work includes the [assembly cell](../../src/content/projects/openPNP-simpore/index.mdx) and [document workflow](../../src/content/projects/qms-document-control/index.mdx). The prior résumés document the ESP32 work and approval time reduction.
- [Vasavi](../../src/content/projects/vasavi-diagnostics/index.mdx) database timings came from a local benchmark with synthetic records. [PulseLens](../../src/content/projects/News-classifier-kafka/index.mdx) reports macro F1 on NewsMTSC. [Retail recommendations](../../src/content/projects/neo4j-product-recommender/index.mdx) use transaction lines from UCI Online Retail.
- The C++ event rate is a synthetic benchmark from the trading-bot project's DESIGN.md. The [batch prototype](../../src/content/projects/y-automatic-sweet%28dhokla%29-maker/index.mdx) and [wrench analysis](../../src/content/projects/z-modelling-fea-wrench/index.mdx) describe the mechanical projects. The hydrofoil study uses the [Fluent results](../../src/content/projects/z-CD-nozzle-simulation/index.mdx) for two cavitation numbers at a fixed angle of attack.
- [Handwriting OCR evaluation](OCR-evaluation.md) documents the separate test of the saved classifier. [Machine-readable metrics](ocr-results.json) include checkpoint hashes, accuracy by character group and common confusions.
