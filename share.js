(function initializeShareModule(root, factory) {
  const shareModule = factory();
  if (typeof module === "object" && module.exports) module.exports = shareModule;
  root.GitProfileShare = shareModule;
})(typeof globalThis !== "undefined" ? globalThis : window, function createShareModule() {
  const PRODUCT_URL = "https://gitprofilelens.vercel.app/";
  const CATEGORY_LABELS = {
    presentation: "Repository presentation",
    descriptions: "Descriptions",
    readme: "README quality",
    discoverability: "Discoverability",
    maintenance: "Maintenance",
    focus: "Portfolio focus",
  };

  /**
   * builds a canonical anonymous audit URL
   * @param {string} username analyzed GitHub username
   * @param {string} productUrl canonical product origin
   * @returns {string} encoded share URL
   */
  function buildShareUrl(username, productUrl = PRODUCT_URL) {
    const url = new URL(productUrl);
    url.pathname = "/";
    url.search = "";
    url.hash = "";
    url.searchParams.set("user", String(username).trim());
    return url.toString();
  }

  /**
   * builds a curiosity-led message from the actual audit result
   * @param {string} username analyzed GitHub username
   * @param {number} score calculated profile score
   * @param {string} productUrl canonical product origin
   * @param {Object} options share options
   * @param {boolean} options.partial true when the score rests on partial evidence
   * @returns {string} share message and URL
   */
  function buildShareText(username, score, productUrl = PRODUCT_URL, { partial = false } = {}) {
    const article = /^(8|11|18)/.test(String(score)) ? "an" : "a";
    // A partial score is not comparable to a complete one, so it is never shared
    // as an invitation to compare.
    if (partial) {
      return `I got ${article} ${score}/100 on a partial GitProfileLens audit (some public data was unavailable). ${buildShareUrl(username, productUrl)}`;
    }
    return `I got ${article} ${score}/100 on GitProfileLens. What's your score? ${buildShareUrl(username, productUrl)}`;
  }

  /**
   * derives compact score-card copy from calculated category scores
   * @param {string} username analyzed GitHub username
   * @param {Object} profileScore calculated overall and category scores
   * @param {Object} options score-card options
   * @param {boolean} options.partial true when the score rests on partial evidence
   * @returns {Object} dynamic score-card content
   */
  function buildScoreCardData(username, profileScore, { partial = false } = {}) {
    const entries = Object.entries(profileScore.categories);
    const strongest = entries.reduce((best, entry) => entry[1] > best[1] ? entry : best);
    const improvement = entries.reduce((weakest, entry) => entry[1] < weakest[1] ? entry : weakest);
    return {
      username: `@${String(username).trim()}`,
      score: profileScore.overall,
      strongest: `${CATEGORY_LABELS[strongest[0]]}: ${strongest[1]}/100`,
      improvement: `${CATEGORY_LABELS[improvement[0]]}: ${improvement[1]}/100`,
      productUrl: new URL(PRODUCT_URL).host,
      ...(partial ? { partial: true } : {}),
    };
  }

  /**
   * escapes public text so Markdown shows it literally on one line
   * @param {*} value text from the audit
   * @returns {string} escaped text
   */
  function escapeMarkdown(value) {
    return String(value ?? "")
      .replace(/\s+/g, " ")
      .trim()
      .replace(/[\\`*_{}[\]()#+!|<>~&]/g, "\\$&");
  }

  /**
   * links a repository name to its public page
   * @param {Object} repository normalized public repository
   * @returns {string} Markdown link, or the plain name when the URL is missing
   */
  function formatRepositoryLink(repository) {
    const name = escapeMarkdown(repository.name);
    return /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+$/.test(repository.url ?? "")
      ? `[${name}](${repository.url})`
      : `${name} (link unavailable)`;
  }

  /**
   * builds a Markdown summary of the public audit recommendations
   *
   * Only repositories in the given list that are not marked private are named. A
   * recommendation about any other repository is left out.
   *
   * @param {Object} report public audit result
   * @param {string} report.username analyzed GitHub username
   * @param {Object} report.profileScore calculated overall and category scores
   * @param {Array<Object>} report.recommendations ranked recommendations
   * @param {Array<Object>} report.repositories normalized public repositories
   * @param {string} report.note what is missing from an incomplete audit, if anything
   * @param {string} productUrl canonical product origin
   * @returns {string} Markdown summary
   */
  function buildRecommendationsMarkdown({ username, profileScore, recommendations, repositories, note = "" }, productUrl = PRODUCT_URL) {
    const publicRepositories = new Map(
      repositories.filter((repository) => repository.private !== true).map((repository) => [repository.name, repository])
    );
    const lines = [`# GitProfileLens recommendations for @${escapeMarkdown(username)}`, ""];
    if (note) lines.push(`> ${escapeMarkdown(note)}`, "");

    lines.push("## Scores", "");
    if (profileScore.evaluated) {
      lines.push("| Category | Score |", "| --- | --- |", `| **Overall** | ${profileScore.overall}/100 |`);
      for (const [key, label] of Object.entries(CATEGORY_LABELS)) {
        const score = profileScore.categories[key];
        lines.push(`| ${label} | ${Number.isFinite(score) ? `${score}/100` : "Not available"} |`);
      }
    } else {
      lines.push("Not scored: there is no public repository evidence.");
    }

    lines.push("", "## Highest-impact improvements", "");
    const items = recommendations
      .map((recommendation) => ({
        ...recommendation,
        links: recommendation.repositories
          .filter((name) => publicRepositories.has(name))
          .map((name) => formatRepositoryLink(publicRepositories.get(name))),
      }))
      .filter((recommendation) => recommendation.links.length > 0);

    if (!profileScore.evaluated) {
      lines.push("No recommendations: there is no public repository evidence to base them on.");
    } else if (items.length === 0) {
      lines.push("No high-impact issues were detected in the public repository data.");
    }
    items.forEach((item, index) => {
      lines.push(
        `${index + 1}. **${escapeMarkdown(item.category)}** (${escapeMarkdown(item.severity)}): ${escapeMarkdown(item.reason)}`,
        `   - Action: ${escapeMarkdown(item.action)}`,
        `   - Repositories: ${item.links.join(", ")}`
      );
    });

    lines.push("", `Audit: ${buildShareUrl(username, productUrl)}`, "");
    return lines.join("\n");
  }

  return { buildRecommendationsMarkdown, buildScoreCardData, buildShareText, buildShareUrl };
});
