# Text generation models

T3 Code uses an LLM for lightweight background text tasks: thread titles, branch names, commit messages, PR titles/descriptions, and voice transcript cleanup. Configure the default in **Settings → Threads → Text generation model** (overridable separately in **Settings → Source control & issues** and **Settings → Voice**).

By default, a coding agent handles these tasks by starting a session per request. Adding a dedicated **text generator** API is usually much faster and cheaper.

## Switch subscriptions when quota runs out

In **Settings → Threads → Text generation**, set **Text generation fallback model** to a model on your other subscription. You can choose a smaller model here even if you use a larger one as the fallback for new threads.

T3 Code checks the primary agent's reported quota before each request. When it's exhausted, tasks using that model switch to the fallback until the quota resets. If the fallback is disabled, also out of quota, or set to **Automatic**, T3 Code looks for an available model.

Dedicated text generator APIs can serve as fallbacks. As primary models, they don't report quota to T3 Code. A request that fails after model selection isn't retried with another provider.

## Add a text generator

Open **Settings → Providers → Text generators → Add generator** (**Add text generator** on mobile; stored per environment; API keys support [Secrets](./secrets.md)):

- **OpenAI** or **Anthropic**: Enter an API key.
- **OpenRouter**: Enter an OpenRouter API key to use any model it serves.
- **Custom (OpenAI-compatible)**: Enter a base URL (e.g. Ollama at `http://localhost:11434/v1` or LM Studio—`localhost` resolves on the environment's server).

Click **Test** beside a model picker to verify the key works, or **Show models** to refresh the catalog. On mobile, **Test** and **Models** are on the generator's own page; pull the list down to refresh it. An enabled generator that fails a request returns an error. Disabling or removing it can select a different provider, including a cloud model. Check the default and any source control or voice overrides before sending private text.

## Limitations

- **Review guides** always require a coding agent (Codex, Claude or Grok Build), not a text generator—choose one under **Settings → Source control & issues → Review guide model**.
- A [managed policy](./managed-policy.md) that restricts providers also disables text generators.
