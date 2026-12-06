import {IRule, IRuleMetadata, RuleTag} from "./_irule";
import {Issue} from "../issue";
import {IObject} from "../objects/_iobject";
import {BasicRuleConfig} from "./_basic_rule_config";
import {Position} from "../position";
import {IRegistry} from "../_iregistry";
import {ICFService} from "../objects/icf_service";

export class AllowedObjectTypesConf extends BasicRuleConfig {
  /** List of allowed object types, example: ["CLAS", "INTF"]
   * @uniqueItems true
  */
  public allowed: string[] = [];
  /** Named exceptions per object type: an object of a type not listed in "allowed" is accepted
   * if its name matches one of the regular expressions for its type, case in-sensitive.
   * For SICF the URL of the service is matched too.
   * Example: {"TABL": ["^zfoo_t_01$"], "SICF": ["^/sap/bc/zfoo/$"]}
   */
  public allowedNames?: {[objectType: string]: string[]} = {};
}

export class AllowedObjectTypes implements IRule {

  private conf = new AllowedObjectTypesConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "allowed_object_types",
      title: "Check allowed object types",
      shortDescription: `Restricts the set of allowed object types.`,
      extendedInformation: `"allowed" is a list of 4 character R3TR object types, example: ["CLAS", "INTF"]

"allowedNames" accepts single objects of a type that is otherwise not allowed, by object name,
example: \`{"allowed": ["CLAS", "INTF"], "allowedNames": {"TABL": ["^zfoo_t_01$"]}}\`
The names are regular expressions, case insensitive. For SICF the URL of the service is matched as well as the object name.`,
      tags: [RuleTag.SingleFile],
    };
  }

  public initialize(_reg: IRegistry) {
    return this;
  }

  private getDescription(objectType: string): string {
    const names = this.namesFor(objectType);
    if (names.length > 0) {
      return "Object type " + objectType + " not allowed, except for names matching " + names.join(", ");
    }
    return "Object type " + objectType + " not allowed";
  }

  private namesFor(objectType: string): string[] {
    const allowedNames = this.getConfig().allowedNames || {};
    for (const key of Object.keys(allowedNames)) {
      if (key.toUpperCase() === objectType) {
        return allowedNames[key] || [];
      }
    }
    return [];
  }

  private isAllowedName(obj: IObject): boolean {
    const patterns = this.namesFor(obj.getType());
    if (patterns.length === 0) {
      return false;
    }

    const candidates = [obj.getName()];
    if (obj instanceof ICFService) {
      const url = obj.getURL();
      if (url !== undefined) {
        candidates.push(url);
      }
    }

    return patterns.some(p => {
      const reg = new RegExp(p, "i");
      return candidates.some(c => reg.test(c));
    });
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: AllowedObjectTypesConf) {
    this.conf = conf;
  }

  public run(obj: IObject): Issue[] {
    const allowed = this.getConfig().allowed || [];
    const allowedNames = this.getConfig().allowedNames || {};
    if (allowed.length === 0 && Object.keys(allowedNames).length === 0) {
      return [];
    }

    const objectType = obj.getType();
    if (allowed.indexOf(objectType) < 0 && this.isAllowedName(obj) === false) {
      const position = new Position(1, 1);
      const issue = Issue.atPosition(
        obj.getFiles()[0],
        position,
        this.getDescription(objectType),
        this.getMetadata().key,
        this.conf.severity);

      return [issue];
    }

    return [];
  }

}