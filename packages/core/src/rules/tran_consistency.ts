import {IRule, IRuleMetadata, RuleTag} from "./_irule";
import {Issue} from "../issue";
import * as Objects from "../objects";
import {IObject} from "../objects/_iobject";
import {IRegistry} from "../_iregistry";
import {BasicRuleConfig} from "./_basic_rule_config";

export class TRANConsistencyConf extends BasicRuleConfig {
}

export class TRANConsistency implements IRule {
  private reg: IRegistry;
  private conf = new TRANConsistencyConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "tran_consistency",
      title: "TRAN consistency",
      shortDescription: `Checks the consistency of transaction codes (TRAN)`,
      extendedInformation: `Checks that the program referenced by a transaction code (TSTC-PGMNA) exists as a PROG object,
or as a FUGR object for SAPL<fugr> function group main programs, taking errorNamespace into account.`,
      tags: [RuleTag.Syntax],
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: TRANConsistencyConf) {
    this.conf = conf;
  }

  public initialize(reg: IRegistry) {
    this.reg = reg;
    return this;
  }

  public run(obj: IObject): Issue[] {
    if (!(obj instanceof Objects.Transaction)) {
      return [];
    }

    const file = obj.getXMLFile();
    if (file === undefined) {
      return [];
    }

    const program = obj.getProgramName()?.trim();
    if (!program) {
      return [];
    }

    if (this.reg.getObject("PROG", program) !== undefined) {
      return [];
    }

    const saplMatch = program.match(/^(\/[A-Z0-9_]+\/)?SAPL(.+)$/i);
    if (saplMatch) {
      const fugrName = (saplMatch[1] ?? "") + saplMatch[2];
      if (this.reg.getObject("FUGR", fugrName) !== undefined) {
        return [];
      }
      if (this.reg.inErrorNamespace(fugrName) === true) {
        const message = `Function group ${fugrName} (program ${program}) not found`;
        return [Issue.atRow(file, 1, message, this.getMetadata().key, this.conf.severity)];
      }
      return [];
    }

    if (this.reg.inErrorNamespace(program) === true) {
      const message = `Program ${program} not found`;
      return [Issue.atRow(file, 1, message, this.getMetadata().key, this.conf.severity)];
    }

    return [];
  }
}
