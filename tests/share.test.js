const test = require("node:test");
const assert = require("node:assert/strict");
const { buildRecommendationsMarkdown, buildScoreCardData, buildShareText, buildShareUrl } = require("../share.js");

test("share URLs use the analyzed username and encode it safely", () => {
  assert.equal(buildShareUrl("quangshuynh"), "https://gitprofilelens.vercel.app/?user=quangshuynh");
  assert.equal(buildShareUrl(" octo-cat "), "https://gitprofilelens.vercel.app/?user=octo-cat");
  assert.equal(buildShareUrl("name with space"), "https://gitprofilelens.vercel.app/?user=name+with+space");
});

test("share text uses the analyzed username and actual score", () => {
  assert.equal(buildShareText("quangshuynh", 89), "I got an 89/100 on GitProfileLens. What's your score? https://gitprofilelens.vercel.app/?user=quangshuynh");
  assert.match(buildShareText("another-user", 74), /74\/100.*user=another-user/);
  assert.doesNotMatch(buildShareText("another-user", 74), /89\/100|quangshuynh/);
});

test("score card data derives dynamic strongest and improvement categories", () => {
  const data = buildScoreCardData("another-user", {
    overall: 74,
    categories: { presentation: 90, descriptions: 80, readme: 55, discoverability: 72, maintenance: 88, focus: 65 },
  });
  assert.deepEqual(data, {
    username: "@another-user",
    score: 74,
    strongest: "Repository presentation: 90/100",
    improvement: "README quality: 55/100",
    productUrl: "gitprofilelens.vercel.app",
  });
});

const categories = { presentation: 90, descriptions: 80, readme: 55, discoverability: 72, maintenance: 88, focus: 65 };
const repositories = [
  { name: "api_toolkit", url: "https://github.com/example/api_toolkit", private: false },
  { name: "portfolio", url: "https://github.com/example/portfolio", private: false },
];
const recommendation = {
  category: "Descriptions",
  severity: "high",
  reason: "2 repositories have no description.",
  action: "Add a description.",
  repositories: ["api_toolkit", "portfolio"],
};

test("recommendations Markdown lists the scores and the ranked recommendations with links", () => {
  assert.equal(buildRecommendationsMarkdown({
    username: "example",
    profileScore: { overall: 74, categories, evaluated: true },
    recommendations: [recommendation, { ...recommendation, category: "README quality", severity: "medium", repositories: ["portfolio"] }],
    repositories,
  }), `# GitProfileLens recommendations for @example

## Scores

| Category | Score |
| --- | --- |
| **Overall** | 74/100 |
| Repository presentation | 90/100 |
| Descriptions | 80/100 |
| README quality | 55/100 |
| Discoverability | 72/100 |
| Maintenance | 88/100 |
| Portfolio focus | 65/100 |

## Highest-impact improvements

1. **Descriptions** (high): 2 repositories have no description.
   - Action: Add a description.
   - Repositories: [api\\_toolkit](https://github.com/example/api_toolkit), [portfolio](https://github.com/example/portfolio)
2. **README quality** (medium): 2 repositories have no description.
   - Action: Add a description.
   - Repositories: [portfolio](https://github.com/example/portfolio)

Audit: https://gitprofilelens.vercel.app/?user=example
`);
});

test("recommendations Markdown of an empty account says that nothing was scored", () => {
  const markdown = buildRecommendationsMarkdown({
    username: "example",
    profileScore: { overall: 0, categories: {}, evaluated: false },
    recommendations: [],
    repositories: [],
    note: "This account has no public repositories.",
  });
  assert.match(markdown, /^> This account has no public repositories\.$/m);
  assert.match(markdown, /Not scored/);
  assert.match(markdown, /No recommendations: there is no public repository evidence/);
  assert.doesNotMatch(markdown, /0\/100/);
});

test("recommendations Markdown marks missing fields in a partial report", () => {
  const markdown = buildRecommendationsMarkdown({
    username: "example",
    profileScore: { overall: 74, categories: { ...categories, readme: undefined }, evaluated: true },
    recommendations: [recommendation],
    repositories: [{ name: "portfolio", url: null, private: false }],
    note: "Partial audit: README data could not be verified.",
  });
  assert.match(markdown, /^> Partial audit/m);
  assert.match(markdown, /^\| README quality \| Not available \|$/m);
  assert.match(markdown, /Repositories: portfolio \(link unavailable\)$/m);
});

test("recommendations Markdown escapes Markdown and leaves private repositories out", () => {
  const markdown = buildRecommendationsMarkdown({
    username: "example",
    profileScore: { overall: 74, categories, evaluated: true },
    recommendations: [
      { ...recommendation, reason: "a | [b](https://evil.example)\n# <img src=x>", repositories: ["portfolio", "secret-project"] },
      { ...recommendation, repositories: ["secret-project"] },
    ],
    repositories: [
      { name: "portfolio", url: "https://evil.example/x)", private: false },
      { name: "secret-project", url: "https://github.com/example/secret-project", private: true },
    ],
  });
  assert.match(markdown, /a \\\| \\\[b\\\]\\\(https:\/\/evil\.example\\\) \\# \\<img src=x\\>/);
  assert.match(markdown, /portfolio \(link unavailable\)/);
  assert.doesNotMatch(markdown, /secret-project|^2\./m);
});
