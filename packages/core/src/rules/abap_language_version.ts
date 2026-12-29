import {Issue} from "../issue";
import {IObject} from "../objects/_iobject";
import {IRegistry} from "../_iregistry";
import {BasicRuleConfig} from "./_basic_rule_config";
import {IRule, IRuleMetadata, RuleTag} from "./_irule";
import {LanguageVersion} from "../version";

/** the objects with ABAP source code, and the XML field abapGit keeps their language version in */
const FIELDS: {[type: string]: string} = {
  "CLAS": "UNICODE",
  "INTF": "UNICODE",
  "PROG": "UCCHECK",
  "FUGR": "UCCHECK",
  "BDEF": "ABAP_LANGU_VERSION",
};

const VERSIONS: {[value: string]: {version: LanguageVersion, name: string}} = {
  "X": {version: LanguageVersion.Normal, name: "Standard ABAP"},
  "2": {version: LanguageVersion.KeyUser, name: "ABAP for Key Users"},
  "5": {version: LanguageVersion.Cloud, name: "ABAP for Cloud Development"},
};

export class ABAPLanguageVersionConf extends BasicRuleConfig {
  /** Also report Standard ABAP objects when the configured language version is ABAP for Cloud Development or
   * ABAP for Key Users */
  public reportStandard: boolean = false;
}

export class ABAPLanguageVersion implements IRule {
  private reg: IRegistry;
  private conf = new ABAPLanguageVersionConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "abap_language_version",
      title: "ABAP language version of the object",
      shortDescription: `Reports objects whose ABAP language version in the XML differs from the configured language version`,
      extendedInformation: `abapGit keeps the ABAP language version of an object in its XML: X is Standard ABAP, 2 is
ABAP for Key Users, and 5 is ABAP for Cloud Development. abaplint checks all objects with the language version of
the configuration, it does not look at the version of the object. An object with another version is activated by
other rules than the ones it was checked with, eg. a class that was created in a cloud package and is moved to a
repository with Standard ABAP.

Standard ABAP objects are not reported when the configuration checks for ABAP for Cloud Development or ABAP for
Key Users, as this is a way to find out if standard code is ready for the cloud. Set "reportStandard" to report them.

Checked: CLAS, INTF, PROG, FUGR and BDEF. Objects without the field are not reported, and nothing is reported for
open-abap.`,
      tags: [RuleTag.SingleFile],
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: ABAPLanguageVersionConf) {
    this.conf = conf;
  }

  public initialize(reg: IRegistry) {
    this.reg = reg;
    return this;
  }

  public run(obj: IObject): Issue[] {
    const field = FIELDS[obj.getType()];
    const file = obj.getXMLFile();
    const config = this.reg.getConfig();
    if (field === undefined || file === undefined || config.isOpenABAP()) {
      return [];
    }

    const configured = Object.values(VERSIONS).find(v => v.version === config.getLanguageVersion());
    const regex = new RegExp(`<${field}>([X25])</${field}>`);
    const rows = file.getRawRows();
    for (let row = 0; row < rows.length; row++) {
      const value = rows[row].match(regex)?.[1];
      const found = value === undefined ? undefined : VERSIONS[value];
      if (found === undefined || configured === undefined || found === configured
          || (found.version === LanguageVersion.Normal && this.conf.reportStandard !== true)) {
        continue;
      }
      // one issue per object, all programs of a function group have the same version
      const message = `The language version of the object is ${found.name}, but it is checked as ${configured.name}`;
      return [Issue.atRow(file, row + 1, message, this.getMetadata().key, this.conf.severity)];
    }

    return [];
  }
}
