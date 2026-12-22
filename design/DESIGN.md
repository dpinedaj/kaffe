# Kaffe: design

Status: waiting for the operator's review of iteration v3.

The mocks are a **capture of the app as it is today**, not a new design. The reference is the running app and its
source; screens, states and omissions are listed in `design/MOCKS.md`, pictures in `design/screens/v3/`.
No interaction, visual or accessibility change is proposed here, and none has been audited.

## Design → code map (ADR.md §Repo layout)
| Page | Built in |
|------|----------|
| Frame (header, rail) | `src/App.tsx`, `src/shared/components/` |
| welcome | `src/shared/components/Welcome.tsx` |
| brew | `src/brew/pages/`, `src/brew/components/` |
| roast-plan, roast-live, roast-review, roast-library | `src/roast/` |
| science | `src/shared/pages/SciencePage.tsx`, `src/science/content.ts` |
| colors, type, spacing | `src/index.css` |
