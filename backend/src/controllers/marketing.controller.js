const {
  validateMarketingBody,
  validateMarketingSafetyBody,
} = require("../schemas/marketing.schema");
const { generateMarketingContent } = require("../services/marketingContent.service");
const { inspectMarketingContents } = require("../services/marketingSafety.service");

async function generate(req, res) {
  const input = validateMarketingBody(req.body || {});
  const result = await generateMarketingContent(input);
  res.json(result);
}

async function inspect(req, res) {
  const contents = validateMarketingSafetyBody(req.body || {});
  res.json(inspectMarketingContents(contents));
}

module.exports = {
  generate,
  inspect,
};
