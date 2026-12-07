# Contributing

Contributions, improvements, and additional DevOps projects (`Project-2`, `Project-3`, etc.) are welcome!

## Workflow
1. Fork the repository and create a feature branch (`git checkout -b feat/your-feature`).
2. Make your changes and verify locally (`npm test` inside `Project-1/app` and `docker compose config --quiet` inside `Project-1`).
3. Ensure no secrets (`.env`, `terraform.tfvars`, AWS keys) are staged.
4. Open a Pull Request against `main` — GitHub Actions CI will automatically validate the React build, tests, Docker build, and Terraform syntax.
