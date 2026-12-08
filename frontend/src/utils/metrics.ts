/** Plain-language explanations used in metric tooltips. */
export const METRIC_HELP: Record<string, string> = {
  accuracy:
    'Share of all transactions classified correctly. Misleading on imbalanced data: predicting "legitimate" for everything scores ~99.8% here.',
  precision:
    'Of the transactions flagged as fraud, the share that really were fraud. Low precision = many false alarms.',
  recall: 'Of the real fraud cases, the share the model caught. Low recall = missed fraud (false negatives).',
  f1: 'Harmonic mean of precision and recall at the chosen threshold.',
  roc_auc:
    'Probability that a random fraud case is scored higher than a random legitimate one. Can look optimistic when negatives vastly outnumber positives.',
  average_precision:
    'Area under the precision-recall curve (PR-AUC). The primary metric here because it focuses on the rare fraud class. A random model scores ≈ the fraud rate (0.0017).',
  false_positive_rate: 'Share of legitimate transactions wrongly flagged as fraud (customer friction).',
  false_negative_rate: 'Share of fraud cases the model missed (financial loss).',
  brier_score:
    'Mean squared error of the predicted probabilities. Lower means better calibrated probabilities.',
  threshold:
    'Probability cut-off above which a transaction is classified as fraud. Chosen on validation data, never on the test set.',
  latency: 'Median wall-clock time to score one transaction on the training machine.',
}
