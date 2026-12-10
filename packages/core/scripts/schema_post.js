/* eslint-disable @typescript-eslint/no-var-requires */
/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require("fs");
const path = require("path");
const abaplint = require("../build/src/index");

// adds the description on top level, so boolean configs also have descriptions
// git on Windows may turn the generated files into CRLF, which makes them show up as modified
// without a visible diff, so always write them with LF
function toLF(text) {
  return text.replace(/\r\n/g, "\n");
}

function run(dir = __dirname) {
  const filename = dir + path.sep + "schema.json";
  const tsFilename = dir + path.sep + "schema.ts";

  const schema = JSON.parse(fs.readFileSync(filename, "utf8"));

  const descriptions = {};
  for (const d in schema.definitions) {
    const description = schema.definitions[d].description;
    if (description !== undefined) {
      descriptions[d] = description;
    }
  }

  for (const rule of abaplint.ArtifactsRules.getRules()) {
    const meta = rule.getMetadata();
    if (meta.shortDescription !== undefined) {
      const extra = meta.tags && meta.tags.length > 0 ? "\nTags: " + meta.tags.join(", ") : "";
      descriptions[meta.key] = meta.shortDescription + extra;
    }
  }

  const rules = schema.definitions.IConfig.properties.rules.properties;
  const targetRules = schema.definitions.IConfig.properties.targetRules.properties;
  for (const rule in rules) {
    const name = rules[rule].anyOf[0]["$ref"].split("/")[2];

    const description = descriptions[name] ? descriptions[name] : descriptions[rule];
    if (description === undefined) {
      console.log("Missing jsdoc/rule description: " + name);
      process.exit(1);
    }
    rules[rule].description = description + "\nhttps://rules.abaplint.org/" + rule;
    targetRules[rule].description = description + "\nhttps://rules.abaplint.org/" + rule;
  }

  addDefaults(schema);

  fs.writeFileSync(filename, toLF(JSON.stringify(schema, null, 2)));
  fs.writeFileSync(tsFilename, toLF(fs.readFileSync(tsFilename, "utf8")));
}

// adds "default" to the properties of a definition, values not already defaulted
function setDefaults(definition, values) {
  if (definition === undefined || definition.properties === undefined) {
    return;
  }
  for (const key of Object.keys(values)) {
    const value = values[key];
    const property = definition.properties[key];
    if (property === undefined || value === undefined || property.default !== undefined) {
      continue;
    }
    property.default = value;
  }
}

// adds "default" to config properties, taken from the default config and fresh rule config instances
function addDefaults(schema) {
  const defaultConfig = abaplint.Config.getDefault().get();
  for (const section of ["global", "syntax"]) {
    const ref = schema.definitions.IConfig.properties[section]["$ref"];
    setDefaults(schema.definitions[ref.split("/")[2]], defaultConfig[section]);
  }

  for (const rule of abaplint.ArtifactsRules.getRules()) {
    const conf = rule.getConfig();
    setDefaults(schema.definitions[conf.constructor.name], conf);
  }
}

if (require.main === module) {
  run();
}

module.exports = {run};
