## Summary

<!-- Briefly describe what this PR changes and why. -->

## Type of Change

- [ ] Bug fix
- [ ] New feature
- [ ] UI / accessibility / 2G mode polish
- [ ] Documentation / CI

## SkillProof Safety Checklist

- [ ] Mock-kit files (`skills/`, `jobs/`, `learners/`, `items/`, `answers/`, `resources/`, `employers/`, `fairness/`) remain untouched
- [ ] `engine.score_open_answer()` still accepts zero protected attributes (`0.0000` probe variance)
- [ ] Blind credentials and `blind=true` recruiter discovery still omit college, tier, marks, gender, and home language
- [ ] No `.env`, API keys, demo passwords, or `*.db*` files committed
- [ ] Changes respect `2G / Low-Data Mode` (`body[data-low-data="true"]`) and mobile width (`360px`)
- [ ] `python -m unittest discover -s tests -v` passes locally
