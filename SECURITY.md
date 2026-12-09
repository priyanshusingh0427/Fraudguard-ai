# Security Policy

## Overview

FraudGuard AI is an educational machine learning project focused on explainable credit card fraud detection.

Security, privacy and responsible AI development are important principles of this project.

## Supported Versions

Security fixes are intended for the latest version of the main branch.

Older versions are not actively maintained.

## Reporting a Vulnerability

If you discover a potential security vulnerability, please report it responsibly.

Use GitHub's private vulnerability reporting feature under the Security tab, if enabled.

Please include:

- A description of the vulnerability.
- Affected components or files.
- Steps to reproduce the issue.
- Potential security impact.
- Suggested mitigation, if available.

Do not publicly disclose sensitive vulnerability details before they have been reviewed.

## Security Considerations

The following areas require ongoing security review:

- API input validation.
- Dependency vulnerabilities.
- Environment variable management.
- CSV file upload validation.
- Database security.
- Model artifact integrity.
- Cross-Origin Resource Sharing (CORS).
- Error handling and information disclosure.

## Data Privacy

FraudGuard AI does not require:

- Credit card numbers.
- CVV codes.
- Banking credentials.
- Personal identification information.
- Real customer financial records.

Users should only use appropriate public, anonymised or synthetic datasets.

## Secure Configuration

When running or deploying FraudGuard AI:

- Never commit credentials or secret keys.
- Keep local environment files outside version control.
- Use trusted model artifacts.
- Verify model artifact checksums.
- Restrict CORS to trusted origins.
- Keep project dependencies updated.
- Use HTTPS for public deployments.
- Disable unnecessary destructive operations.
- Avoid exposing sensitive information in logs.

## Known Security Limitations

FraudGuard AI is currently an educational prototype.

The application does not currently provide production-grade authentication or authorisation.

It must not be used to process confidential financial information or real customer records.

## Responsible AI

Model predictions represent experimental transaction risk estimates.

Predictions must not be treated as definitive evidence of fraudulent activity.

Human oversight, independent validation and appropriate security controls are necessary before considering real-world financial applications.

## Production Readiness

Before production use, additional safeguards would be required:

- Authentication and role-based access control.
- API rate limiting.
- Security monitoring and audit logging.
- Independent security testing.
- Data encryption and retention policies.
- Regulatory and privacy compliance.
- Continuous model monitoring.
- Incident response procedures.

## Disclaimer

FraudGuard AI is intended for educational, research and portfolio purposes.

It is not a certified financial security product and must not be relied upon for autonomous financial decisions.

---

FraudGuard AI | Security, Privacy and Responsible AI
