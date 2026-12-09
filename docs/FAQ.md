# FraudGuard AI — Frequently Asked Questions

## General

### What is FraudGuard AI?

FraudGuard AI is an end-to-end machine learning application for detecting potentially fraudulent credit card transactions using predictive analytics and explainable AI.

### What is the objective of this project?

The project demonstrates machine learning, fraud detection, explainable AI, API development and full-stack engineering.

### Is FraudGuard AI production-ready?

No. It is an educational and portfolio prototype that requires additional security, validation and monitoring before production use.

## Machine Learning

### Which dataset is used?

The ULB Credit Card Fraud Detection dataset containing 284,807 transactions, including 492 fraudulent transactions.

### Which models are evaluated?

- Logistic Regression with class weights
- Logistic Regression with SMOTE
- Decision Tree with class weights
- Random Forest with class weights
- Random Forest with SMOTE
- XGBoost with scale_pos_weight
- XGBoost with SMOTE
- Isolation Forest

### Which model was selected?

XGBoost with scale_pos_weight was selected based on validation performance.

### What is the model's performance?

| Metric | Test Result |
|---|---|
| ROC-AUC | 96.3% |
| Average Precision | 80.6% |
| Precision | 97.2% |
| Recall | 73.7% |
| F1 Score | 83.8% |

These results are specific to the documented held-out test dataset and do not guarantee real-world performance.

### Why is accuracy not sufficient?

Fraud detection datasets are highly imbalanced. Accuracy alone can hide poor fraud detection performance.

Precision, recall, F1 score and average precision provide more meaningful evaluation.

## Explainable AI

### What is SHAP?

SHAP stands for SHapley Additive exPlanations. It explains how individual features contribute to model predictions.

### Can the model make incorrect predictions?

Yes. False positives and false negatives are possible. Predictions should be interpreted as experimental risk estimates.

## Technical Questions

### What technologies are used?

- Python
- Scikit-learn
- XGBoost
- SHAP
- FastAPI
- React
- TypeScript
- Tailwind CSS
- SQLAlchemy
- Docker
- GitHub Actions

### Can I run the application without the original dataset?

Yes. FraudGuard AI supports synthetic demo data.

### Where can I access the API documentation?

http://localhost:8000/docs

### Does the application support batch predictions?

Yes. Supported CSV files can be submitted for batch transaction scoring.

### Does the application support reports?

Yes. FraudGuard AI supports PDF and CSV reports.

### Can I run the project using Docker?

Run the following command from the repository root:

    docker compose up --build

Then open http://localhost:8080.

## Security and Privacy

### Does FraudGuard AI require credit card details?

No. The application does not require credit card numbers, CVVs or banking credentials.

### Can I upload real customer data?

No. The current application is an educational prototype without authentication. Use appropriate public, anonymised or synthetic datasets only.

## Contributions

### How can I contribute?

Read the [Contribution Guidelines](../CONTRIBUTING.md) before submitting changes.

### Where can I find future development plans?

See the [Development Roadmap](../DEVELOPMENT_ROADMAP.md).

## Related Documentation

- [Project README](../README.md)
- [Architecture](ARCHITECTURE.md)
- [API Documentation](API.md)
- [Configuration](CONFIGURATION.md)
- [Deployment Guide](DEPLOYMENT.md)
- [Project Status](../PROJECT_STATUS.md)
- [Changelog](../CHANGELOG.md)

---

FraudGuard AI — Machine Learning, Explainable AI and Responsible Fraud Detection.
