import {Version, LanguageVersion, ABAPRelease, versionToABAPRelease, Release, defaultRelease, VersionOldOrNew, ReleaseName} from "./version";
import {ArtifactsRules} from "./artifacts_rules";
import {IRule} from "./rules/_irule";
import {IConfig, IGlobalConfig, ISyntaxSettings, IConfiguration} from "./_config";
import * as JSON5 from "json5";

// assumption: this class is immutable
export class Config implements IConfiguration {
  private readonly config: IConfig;
  /** default rule configuration as JSON, building it is expensive, so its only done once */
  private static defaultRules: string | undefined = undefined;

  public static getDefault(ver?: VersionOldOrNew, langVer?: LanguageVersion): Config {
    const version: VersionOldOrNew =
      langVer !== undefined
        ? {
          release: ver === undefined || ver === Version.Cloud
            ? Release.Newest.name as ReleaseName
            : typeof ver === "string"
              ? versionToABAPRelease(ver).name as ReleaseName
              : ver.release,
          language: langVer,
        }
        : ver ?? {
          release: Release.Newest.name as ReleaseName,
          language: LanguageVersion.Normal,
        };

    // defaults: dont skip anything, report everything. The user can decide to skip stuff
    // its difficult to debug errors not being reported
    const config: IConfig = {
      global: {
        files: "/src/**/*.*",
        exclude: [],
        noIssues: [],
        skipGeneratedBOPFInterfaces: false,
        skipGeneratedFunctionGroups: false,
        skipGeneratedGatewayClasses: false,
        skipGeneratedPersistentClasses: false,
        skipGeneratedProxyClasses: false,
        skipGeneratedProxyInterfaces: false,
        skipDependencyProcedures: true,
        skipDependencyTestclasses: true,
        useApackDependencies: false,
        skipIncludesWithoutMain: false,
        errorOnDuplicateFilenames: false,
      },
      dependencies: [{
        url: "https://github.com/abaplint/deps",
        folder: "/deps",
        files: "/src/**/*.*",
      }],
      syntax: {
        version,
        errorNamespace: "^(Z|Y|LCL\_|TY\_|LIF\_)",
        globalConstants: [],
        ambigiousVoids: [],
        globalMacros: [],
      },
      rules: JSON.parse(Config.getDefaultRules()),
    };

    return new Config(JSON.stringify(config));
  }

  private static getDefaultRules(): string {
    if (this.defaultRules === undefined) {
      const rules: any = {};

      const sorted = ArtifactsRules.getRules().sort((a, b) => {
        return a.getMetadata().key.localeCompare(b.getMetadata().key);
      });

      for (const rule of sorted) {
        rules[rule.getMetadata().key] = rule.getConfig();
      }

      this.defaultRules = JSON.stringify(rules);
    }
    return this.defaultRules;
  }

  public getEnabledRules(): IRule[] {
    const rules: IRule[] = [];
    for (const rule of ArtifactsRules.getRules()) {
      const ruleConfig = this.config["rules"]?.[rule.getMetadata().key];
      const ruleExists = ruleConfig !== undefined;

      if (ruleExists) {
        if (ruleConfig === false) { // "rule": false
          continue;
        } else if (ruleConfig === true) { // "rule": true
          rules.push(rule);
        } else if (typeof ruleConfig === "object") { // "rule": { ...config }
          if (this.config.global?.ruleOptionDefaults === true) {
            // an option the object leaves out keeps the rule's default, see #4708
            rule.setConfig({...(rule.getConfig() as unknown as object), ...ruleConfig});
          } else {
            rule.setConfig(ruleConfig);
          }
          rules.push(rule);
        }
      }
    }

    return rules;
  }

  /** Names in "rules" which are not a rule, these are ignored. A name set to false is not returned, nothing is lost */
  public getUnknownRules(): string[] {
    const known = new Set(ArtifactsRules.getRules().map(r => r.getMetadata().key));
    const rules: {[key: string]: unknown} = this.config["rules"] ?? {};
    return Object.keys(rules).filter(key => rules[key] !== false && known.has(key) === false);
  }

  /** Options in the rule config objects which the rule does not have, these are ignored.
   * "optionOf" is the only rule which has an option of that name, if there is exactly one */
  public getUnknownRuleOptions(): {rule: string, option: string, optionOf?: string}[] {
    const ret: {rule: string, option: string, optionOf?: string}[] = [];
    const known = ArtifactsRules.getRules().map(r => {
      return {key: r.getMetadata().key, options: Object.keys(r.getConfig() as unknown as object)};
    });

    for (const rule of known) {
      const ruleConfig = this.config["rules"]?.[rule.key];
      if (typeof ruleConfig !== "object" || ruleConfig === null) {
        continue;
      }
      for (const option of Object.keys(ruleConfig)) {
        if (rule.options.includes(option) === false) {
          const others = known.filter(k => k.options.includes(option));
          ret.push({rule: rule.key, option, optionOf: others.length === 1 ? others[0].key : undefined});
        }
      }
    }

    return ret;
  }

  public constructor(json: string) {
    // huh, hack
    if (JSON5.parse === undefined) {
      // @ts-ignore
      JSON5.parse = JSON5.default.parse;
    }
    try {
      // much faster than JSON5, and the default configuration is always plain JSON
      this.config = JSON.parse(json);
    } catch {
      this.config = JSON5.parse(json);
    }

    if (this.config.global === undefined) {
      this.config.global = Config.getDefault().getGlobal();
    }
    if (this.config.syntax === undefined) {
      this.config.syntax = Config.getDefault().getSyntaxSetttings();
    }
    if (this.config.syntax.globalMacros === undefined) {
      this.config.syntax.globalMacros = [];
    }
    if (this.config.syntax.globalConstants === undefined) {
      this.config.syntax.globalConstants = [];
    } else {
      // remove duplicates,
      this.config.syntax.globalConstants = [...new Set(this.config.syntax.globalConstants)];
    }
    if (this.config.syntax.ambigiousVoids === undefined) {
      this.config.syntax.ambigiousVoids = [];
    } else {
      this.config.syntax.ambigiousVoids = [...new Set(this.config.syntax.ambigiousVoids)];
    }
    if (this.config.global.skipIncludesWithoutMain === undefined) {
      this.config.global.skipIncludesWithoutMain = false;
    }
    if (this.config.global.errorOnDuplicateFilenames === undefined) {
      this.config.global.errorOnDuplicateFilenames = false;
    }
    this.checkVersion();
  }

  public get(): IConfig {
    return this.config;
  }

  public readByKey(rule: string, key: string) {
    if (this.config["rules"]) {
      return this.config["rules"][rule] ? this.config["rules"][rule][key] : undefined;
    } else {
      return undefined;
    }
  }

  public readByRule(rule: string) {
    return this.config["rules"][rule];
  }

  public getGlobal(): IGlobalConfig {
    return this.config.global;
  }

  public getSyntaxSetttings(): ISyntaxSettings {
    return this.config.syntax;
  }

  public getRelease(): ABAPRelease {
    const v = this.config.syntax.version;
    if (v !== undefined && typeof v !== "string") {
      return Release[v.release];
    }
    if (this.config.global === undefined || v === undefined) {
      return defaultRelease;
    }
    return versionToABAPRelease(v);
  }

  public isOpenABAP(): boolean {
    return this.getRelease() === Release["open-abap"];
  }

  public getVersion(): Version {
    const v = this.config.syntax.version;
    if (this.config.global === undefined || v === undefined || typeof v !== "string") {
      return Version.v816;
    }
    return v;
  }

  public getLanguageVersion(): LanguageVersion {
    const v = this.config.syntax.version;
    if (v !== undefined && typeof v !== "string") {
      return v.language;
    }
    return LanguageVersion.Normal;
  }

  private checkVersion() {
    const version = this.config.syntax.version;
    if (version === undefined || typeof version !== "string") {
      return; // undefined handled in getVersion, object form is already explicit
    }
    let match = false;
    const vers: any = Version;
    for (const v in Version) {
      if (vers[v] === version) {
        match = true;
        break;
      }
    }
    if (match === false) {
      this.config.syntax.version = undefined;
      return;
    }
    if (version === Version.Cloud) {
      this.config.syntax.version = {
        release: Release.Newest.name as ReleaseName,
        language: LanguageVersion.Cloud,
      };
    }
    // OpenABAP keeps its own version identity; open-abap-ness is derived from the
    // release in getOpenABAP() rather than a separate stored flag.
  }

}
