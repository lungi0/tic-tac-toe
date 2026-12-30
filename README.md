# Tic-tac-toe self-play

An Angular app in which an AI learns tic-tac-toe from scratch through self-play, using TensorFlow.js. Try it at https://lungi0.github.io/tic-tac-toe/.

```bash
npm install
npm start        # ng serve, then open http://localhost:4200/
npm run build    # production build in dist/tic-tac-toe
```

The [AI module](src/app/ai/) runs without Angular. See [how the learner works](development.md#how-the-learner-works) for an introduction or [how to reuse it for Connect 4](development.md#reuse-the-ai-for-connect-4) for integration instructions. [AGENTS.md](AGENTS.md) covers project goals and conventions.

## License

Copyright (C) 2026 O'Nun Studios.

This project is licensed under the [GNU General Public License, version 3 only](LICENSE) (`GPL-3.0-only`). Third-party dependencies retain their own licenses; the published site lists them in `3rdpartylicenses.txt`.
