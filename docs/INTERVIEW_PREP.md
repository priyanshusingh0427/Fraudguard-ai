# Interview preparation notes

Notes for explaining FraudGuard AI in interviews. Numbers come from the real training run recorded in
`artifacts/metrics.json` (model version `xgboost-scale-pos-weight-20261208-072548`). Re-check them if you retrain.

## 30-second pitch

"FraudGuard AI is an end-to-end fraud detection prototype on the public ULB credit card dataset: 284,807
transactions with only 492 frauds. I built a leakage-safe training pipeline that compares seven imbalance-aware
models, calibrates the winner and tunes its decision threshold on a validation split, then evaluates once on a
held-out test set. The best model, XGBoost with `scale_pos_weight`, reaches a test PR-AUC of 0.806 and catches
74% of test frauds at 97% precision. A FastAPI service serves predictions with SHAP
explanations, and a React dashboard shows the data, model evaluation and explanations. It's an educational
prototype, not a production fraud system."

## Key numbers (test split, 56,746 rows, 95 frauds)

| Metric | Value |
|--------|-------|
| Average precision (PR-AUC) | 0.806 |
| ROC-AUC | 0.963 |
| Precision @ threshold 0.591 | 0.972 |
| Recall | 0.737 |
| F1 | 0.838 |
| Confusion matrix | TN 56,649 · FP 2 · FN 25 · TP 70 |

## Questions you should expect

**Why not accuracy?**
Fraud is 0.17% of rows. A model that always says "legitimate" scores 99.83% accuracy and catches nothing.
I used average precision for model selection because it focuses on the positive class and doesn't need a threshold.

**Why PR-AUC over ROC-AUC?**
ROC-AUC includes the true negative rate, which is huge and easy here, so ROC-AUC looks great for almost any model
(even weak ones score above 0.9). PR-AUC moves when precision on the rare class changes, which is what matters.

**How did you avoid data leakage?**
1. Dropped 1,081 exact duplicate rows *before* splitting, so the same row can't be in train and test.
2. All preprocessing and SMOTE live inside an imblearn pipeline, so they're fitted on training folds only.
3. Model choice, calibration method and threshold were all picked on the validation split.
4. The test split was used once, at the end.

**Why is SMOTE inside the pipeline?**
If you oversample before cross-validation, synthetic points derived from a validation-fold fraud end up in the
training fold. CV scores then look better than reality.

**Class weights vs SMOTE vs `scale_pos_weight`: which won?**
On validation AP, XGBoost with `scale_pos_weight` won (0.883 vs 0.876 for XGBoost + SMOTE and 0.875 for
Random Forest + SMOTE), so that is the deployed model. On the test split XGBoost + SMOTE actually scored a little
higher (0.829 vs 0.818). I kept the validation-based choice anyway: picking the model by its test score would
turn the test set into a second validation set. The gaps are small enough that, with 95 test frauds, they're
within noise. Re-weighting is also cheaper than SMOTE (1.6 s vs 1.8 s to fit here, and much less for Random Forest).

Note also that the calibrated deployed model's test AP (0.806) is slightly below its uncalibrated base (0.818):
isotonic calibration is a step function, so it creates ties among scores and loses a bit of ranking resolution
in exchange for better probabilities (validation Brier 0.000314 vs 0.000340 uncalibrated).

**Why calibrate?**
Tree ensembles trained with re-weighting produce scores, not probabilities. Calibration (sigmoid or isotonic,
chosen by validation Brier score) makes "0.8" mean roughly 80%, which is what a risk category or a human reviewer needs.

**How was the threshold chosen?**
Max-F1 on the validation split (0.591). In a real bank you'd pick it from the cost of a missed fraud vs the cost
of a false alarm and the review team's capacity. The risk bands are: high if p ≥ t, uncertain if p ≥ t/2, else low.

**What do the SHAP values mean if the features are PCA components?**
They show which components pushed a prediction up or down, but V1–V28 are anonymised, so you can't say
"this was flagged because of the merchant". The app says that openly instead of inventing explanations.

**What would you change for production?**
- Time-based split instead of random (fraud patterns drift; random splits are optimistic)
- Cost-based thresholding and a human review queue for the uncertain band
- Monitoring: drift (PSI is already implemented for batch uploads), alert rates, delayed-label feedback
- Real features: velocity, device, merchant history; this dataset has none of these
- Authentication, audit logging, model signing instead of only checksums

**Why Isolation Forest so low?**
It's unsupervised; it finds rare points, and many rare points aren't fraud. Test AP 0.124 shows why labelled data matters.

**Biggest limitations**
Two days of data from 2013, anonymised features, a random split, and a small positive class: 95 test frauds
means each missed fraud moves recall by about 1.1 percentage points. Results shouldn't be read as precise to the third decimal.

## Architecture talking points

- Monorepo: `ml/` (training), `backend/` (FastAPI), `frontend/` (React + TypeScript)
- Model artifacts are versioned, checksum-verified on load and tracked in a small registry; MLflow tracks runs
- The API scores every dataset row at startup so dashboards show real model output, not hardcoded numbers
- Synthetic demo mode keeps the app usable without the dataset, and is labelled everywhere
- CI runs lint, type checks, tests, a demo training run and Docker builds on every push
