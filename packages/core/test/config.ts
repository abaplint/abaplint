import * as fs from "fs";
import * as path from "path";
import {expect} from "chai";
import {ArtifactsRules} from "../src/artifacts_rules";
import {Config} from "../src/config";
import {IConfig} from "../src/_config";
import {Version} from "../src/version";
import {Registry} from "../src/registry";
import {MemoryFile} from "../src/files/memory_file";
import {CheckSubrcConf} from "../src/rules/check_subrc";

function getConfig(rules: any, ruleOptionDefaults?: boolean): IConfig {
  return {
    global: {
      files: "/src/**/*.*",
      ...ruleOptionDefaults === undefined ? {} : {ruleOptionDefaults},
      skipGeneratedGatewayClasses: true,
      skipGeneratedPersistentClasses: true,
      skipGeneratedFunctionGroups: true,
    },
    dependencies: [],
    syntax: {
      version: Version.v702,
      errorNamespace: "^(Z|Y)",
      globalConstants: [],
      ambigiousVoids: [],
      globalMacros: [],
    },
    rules: rules,
  };
}

describe("Config", () => {

  it("It should include all mentioned rules", () => {
    const config: IConfig = getConfig({
      "7bit_ascii": {
      },
      "avoid_use": {
        enabled: true,
      },
      "short_case": {
        enabled: false, // this is deprecated and has no effect. the rule is enabled
      },
    });

    const conf = new Config(JSON.stringify(config));
    expect(conf.getEnabledRules().length).to.equal(3);
  });

  it("Should never auto enable unspecified rules", () => {
    const config: IConfig = getConfig({});

    const conf = new Config(JSON.stringify(config));
    const enabledRuleCount = conf.getEnabledRules().length;

    expect(enabledRuleCount).to.equal(0);
  });

  it("should support Boolean rules with true/false", () => {
    const config = getConfig({
      "7bit_ascii": true,
      "avoid_use": false,
      "short_case": {
        enabled: false, // no longer supported. this rule is enabled.
      },
    });

    const conf = new Config(JSON.stringify(config));
    expect(conf.getEnabledRules().length).to.equal(2);
  });

  it("should support JSON5 (comments, trailing comma)", () => {
    const config = getConfig({
      "7bit_ascii": true,
      "check_comments": true,
      "avoid_use": true,
    });

    const confString = JSON.stringify(config, null, 2)
      .replace("\"check_comments\"", "//\"check_comments\"")
      .replace("\"avoid_use\": true", "\"avoid_use\": true,");
    const conf = new Config(confString);
    expect(conf.getEnabledRules().length).to.equal(2);
  });

  it("should not do anything bad if you have an old config, old behavior for false", () => {
    const config = getConfig({}) as any;
    config.global.applyUnspecifiedRules = false;

    const conf = new Config(JSON.stringify(config));
    expect(conf.getEnabledRules().length).to.equal(0);
  });

  it("should not do anything bad if you have an old config, new behavior for true", () => {
    const config = getConfig({}) as any;
    config.global.applyUnspecifiedRules = true;

    const conf = new Config(JSON.stringify(config));
    expect(conf.getEnabledRules().length).to.equal(0);
  });

  it("invalid version should fall back to default version", () => {
    const config: IConfig = getConfig({});
    // @ts-ignore
    config.syntax.version = "somethingsomethign";

    const conf = new Config(JSON.stringify(config));

    expect(conf.getVersion()).to.equal(Version.v816);
  });


  it("an option the rule config object leaves out keeps the rule's default with global.ruleOptionDefaults, #4708", () => {
    const conf = new Config(JSON.stringify(getConfig({"check_subrc": {"exclude": ["/src/legacy/"]}}, true)));
    const rule = conf.getEnabledRules().find(r => r.getMetadata().key === "check_subrc")!;
    const ruleConf = rule.getConfig() as unknown as CheckSubrcConf;
    expect(ruleConf.exclude).to.deep.equal(["/src/legacy/"]);
    expect(ruleConf.readTable).to.equal(true);
    expect(ruleConf.selectSingle).to.equal(true);
  });

  it("an option the rule config object sets wins over the default with global.ruleOptionDefaults", () => {
    const conf = new Config(JSON.stringify(getConfig({"check_subrc": {"readTable": false}}, true)));
    const rule = conf.getEnabledRules().find(r => r.getMetadata().key === "check_subrc")!;
    const ruleConf = rule.getConfig() as unknown as CheckSubrcConf;
    expect(ruleConf.readTable).to.equal(false);
    expect(ruleConf.selectSingle).to.equal(true);
  });

  it("a partial rule config object still reports with global.ruleOptionDefaults, #4708", () => {
    const abap = `DATA lt_tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
DATA lv_i TYPE i.
READ TABLE lt_tab INDEX 1 INTO lv_i.
WRITE lv_i.`;
    const config = getConfig({"check_subrc": {"exclude": []}}, true);
    config.syntax.version = Version.v750;
    const reg = new Registry(new Config(JSON.stringify(config)));
    reg.addFile(new MemoryFile("zfoo.prog.abap", abap)).parse();
    const issues = reg.findIssues().filter(i => i.getKey() === "check_subrc");
    expect(issues.length).to.equal(1);
  });

  it("without global.ruleOptionDefaults an option the rule config object leaves out stays undefined", () => {
    for (const flag of [undefined, false]) {
      const conf = new Config(JSON.stringify(getConfig({"check_subrc": {"exclude": ["/src/legacy/"]}}, flag)));
      const rule = conf.getEnabledRules().find(r => r.getMetadata().key === "check_subrc")!;
      const ruleConf = rule.getConfig() as unknown as CheckSubrcConf;
      expect(ruleConf.exclude).to.deep.equal(["/src/legacy/"]);
      expect(ruleConf.readTable).to.equal(undefined);
    }
  });

  it("unknown rules", () => {
    const conf = new Config(JSON.stringify(getConfig({
      "avoid_use": true,
      "check_subcr": {"readTable": false},
      "typo_rule": true,
      "removed_rule": false,
    })));
    expect(conf.getUnknownRules()).to.deep.equal(["check_subcr", "typo_rule"]);
  });

  it("unknown rules, none in the default configuration", () => {
    expect(Config.getDefault().getUnknownRules()).to.deep.equal([]);
  });

  it("unknown rules, no rules in the configuration", () => {
    expect(new Config("{}").getUnknownRules()).to.deep.equal([]);
  });

  it("unknown rule options, not found in the rule", () => {
    const conf = new Config(JSON.stringify(getConfig({
      "avoid_use": {"exclude": [], "severity": "Error", "define": true, "execSQL": true, "typoOption": 1, "check": true},
      "check_subrc": {"readTable": false},
      "dangerous_statement": true,
      "obsolete_statement": false,
    })));
    expect(conf.getUnknownRuleOptions()).to.deep.equal([
      {rule: "avoid_use", option: "execSQL", optionOf: "dangerous_statement"},
      {rule: "avoid_use", option: "typoOption", optionOf: undefined},
      {rule: "avoid_use", option: "check", optionOf: undefined}, // several rules have this option
    ]);
  });

  it("unknown rule options, none in the default configuration", () => {
    expect(Config.getDefault().getUnknownRuleOptions()).to.deep.equal([]);
  });

  it("unknown rule options, no rules in the configuration", () => {
    expect(new Config("{}").getUnknownRuleOptions()).to.deep.equal([]);
  });

  it("every option in the schema is initialized in the rule, else it is reported as unknown", () => {
    const schema = JSON.parse(fs.readFileSync(path.join(__dirname, "../../scripts/schema.json"), "utf8"));
    const rules = schema.definitions.IConfig.properties.rules.properties;
    const missing: string[] = [];
    for (const rule of ArtifactsRules.getRules()) {
      const key = rule.getMetadata().key;
      const options = Object.keys(rule.getConfig() as unknown as object);
      const name = rules[key]?.anyOf[0]["$ref"].split("/")[2]; // undefined for a new rule, "npm run schema" adds it
      for (const option of Object.keys(schema.definitions[name]?.properties ?? {})) {
        if (options.includes(option) === false) {
          missing.push(key + "." + option);
        }
      }
    }
    expect(missing).to.deep.equal([]);
  });

});
