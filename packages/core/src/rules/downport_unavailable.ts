import * as Statements from "../abap/2_statements/statements";
import * as Tokens from "../abap/1_lexer/tokens";
import * as Expressions from "../abap/2_statements/expressions";
import {StatementNode} from "../abap/nodes";
import {Unknown} from "../abap/2_statements/statements/_statement";
import {StatementParser} from "../abap/2_statements/statement_parser";
import {Lexer} from "../abap/1_lexer/lexer";
import {ABAPFile} from "../abap/abap_file";
import {AbstractToken} from "../abap/1_lexer/tokens/abstract_token";
import {ABAPObject} from "../objects/_abap_object";
import {IObject} from "../objects/_iobject";
import {IFile} from "../files/_ifile";
import {Issue} from "../issue";
import {IRegistry} from "../_iregistry";
import {BasicRuleConfig} from "./_basic_rule_config";
import {IRule, IRuleMetadata, RuleTag} from "./_irule";
import {Release, releaseAtLeast} from "../version";

export class DownportUnavailableConf extends BasicRuleConfig {
  /** Object types that do not exist before 7.40
   * @uniqueItems true
  */
  public objectTypes: string[] = ["BDEF", "DCLS", "DDLS", "DDLX", "DRTY", "G4BA", "HTTP", "SAMC", "SAPC", "SIA6", "SRVB", "SRVD"];
  /** Regular expressions, case insensitive, for the names of classes and interfaces that do not exist before 7.40
   * @uniqueItems true
  */
  public classes: string[] = ["^cl_abap_behavior_", "^xco_", "^cl_apc_", "^if_apc_", "^cl_web_http_client_manager$", "^(cl|cx|if)_aic_"];
}

type Reason = {file: IFile, token?: AbstractToken, text: string};

const EML = [
  Statements.ModifyEntities,
  Statements.ReadEntities,
  Statements.CommitEntities,
  Statements.ConvertKey,
  Statements.RollbackEntities,
  Statements.GetPermissions,
  Statements.SetLocks,
  Statements.RaiseEntityEvent,
];

export class DownportUnavailable implements IRule {
  private conf = new DownportUnavailableConf();
  private reasons: Map<IObject, Reason> = new Map();

  public getMetadata(): IRuleMetadata {
    return {
      key: "downport_unavailable",
      title: "Downport unavailable",
      shortDescription: `Reports the objects that have no 7.02 form, so the downport cannot lower them`,
      extendedInformation: `Runs when the configured version is below v740sp02, and not open-abap.

One finding per object, with the first reason found:
* the object type does not exist before 7.40, see "objectTypes", eg. CDS views and RAP behavior definitions
* the code contains an EML statement, MODIFY/READ/COMMIT/ROLLBACK ENTITIES, CONVERT KEY OF, GET PERMISSIONS, SET LOCKS or
RAISE ENTITY EVENT, which no 7.02 statement can replace
* the code names a class or interface that does not exist before 7.40, see "classes", eg. a behavior pool
inheriting from CL_ABAP_BEHAVIOR_HANDLER
* the code names another object of the project that is reported by this rule

The statements the downport rule lowers are not reported. The list of reported objects is the list of
objects to leave out of a 7.02 build.`,
      tags: [RuleTag.Downport],
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: DownportUnavailableConf) {
    this.conf = conf;
  }

  public initialize(reg: IRegistry) {
    this.reasons = new Map();

    const config = reg.getConfig();
    if (releaseAtLeast(config.getRelease(), Release.v740sp02) || config.isOpenABAP()) {
      return this;
    }

    const types = new Set((this.conf.objectTypes ?? []).map(t => t.toUpperCase()));
    const classes = (this.conf.classes ?? []).map(c => new RegExp(c, "i"));

    const objects: IObject[] = [];
    for (const obj of reg.getObjects()) {
      if (reg.isDependency(obj)) {
        continue;
      }
      objects.push(obj);
      const reason = this.ownReason(obj, types, classes);
      if (reason !== undefined) {
        this.reasons.set(obj, reason);
      }
    }

    // an object that names a reported object is reported too, until nothing changes
    const names = new Map<IObject, Map<string, {file: IFile, token: AbstractToken}>>();
    for (const obj of objects) {
      if (obj instanceof ABAPObject && !this.reasons.has(obj)) {
        names.set(obj, this.identifiers(obj));
      }
    }
    let changed = true;
    while (changed) {
      changed = false;
      for (const [obj, ids] of names) {
        if (this.reasons.has(obj)) {
          continue;
        }
        for (const [other] of this.reasons) {
          const found = ids.get(other.getName().toUpperCase());
          if (found !== undefined && other !== obj) {
            this.reasons.set(obj, {file: found.file, token: found.token,
              text: "uses " + other.getType() + " " + other.getName() + ", which has no 7.02 form"});
            changed = true;
            break;
          }
        }
      }
    }

    return this;
  }

  public run(obj: IObject): Issue[] {
    const reason = this.reasons.get(obj);
    if (reason === undefined) {
      return [];
    }
    const message = obj.getType() + " " + obj.getName() + " has no 7.02 form: " + reason.text;
    if (reason.token !== undefined) {
      return [Issue.atToken(reason.file, reason.token, message, this.getMetadata().key, this.conf.severity)];
    }
    return [Issue.atRow(reason.file, 1, message, this.getMetadata().key, this.conf.severity)];
  }

/////////////////////////////

  private ownReason(obj: IObject, types: Set<string>, classes: RegExp[]): Reason | undefined {
    const files = obj.getFiles();
    if (types.has(obj.getType()) && files.length > 0) {
      return {file: files[0], text: "object type " + obj.getType() + " does not exist before 7.40"};
    }
    if (!(obj instanceof ABAPObject)) {
      return undefined;
    }

    for (const file of obj.getABAPFiles()) {
      const statements = this.newestStatements(file);
      for (const statement of statements) {
        if (EML.some(e => statement.get() instanceof e)) {
          const tokens = statement.getTokens();
          return {file, token: tokens[0], text: "EML statement " + tokens[0].getStr().toUpperCase() + " " +
            tokens[1].getStr().toUpperCase() + " does not exist before 7.54"};
        }
      }
      for (const statement of statements) {
        for (const token of this.classNames(statement)) {
          const name = token.getStr();
          if (classes.some(c => c.test(name))) {
            return {file, token, text: "uses " + name.toUpperCase() + ", which does not exist before 7.40"};
          }
        }
      }
    }

    return undefined;
  }

  /** the statements as the newest release reads them, the configured release leaves the newer statements unknown */
  private newestStatements(file: ABAPFile): readonly StatementNode[] {
    if (file.getStatements().some(s => s.get() instanceof Unknown) === false) {
      return file.getStatements();
    }
    const lexed = new Lexer().run(file);
    return new StatementParser(Release.Newest).run([lexed], [])[0].statements;
  }

  /** the tokens that name a class or interface statically, a name in a dynamic call is not a dependency */
  private classNames(statement: StatementNode): AbstractToken[] {
    const ret: AbstractToken[] = [];
    for (const e of statement.findAllExpressionsMulti([Expressions.ClassName, Expressions.SuperClassName, Expressions.InterfaceName])) {
      ret.push(e.getFirstToken());
    }
    for (const t of statement.findAllExpressions(Expressions.TypeName)) {
      const tokens = t.getAllTokens();
      // cl_foo=>type, or the name after REF TO
      if (tokens.length > 1 && (tokens[1] instanceof Tokens.StaticArrow || tokens[1] instanceof Tokens.InstanceArrow)) {
        ret.push(tokens[0]);
      }
    }
    const all = statement.getTokens();
    for (let i = 2; i < all.length; i++) {
      if (all[i - 2].getStr().toUpperCase() === "REF" && all[i - 1].getStr().toUpperCase() === "TO") {
        ret.push(all[i]);
      }
    }
    for (const t of statement.findAllExpressions(Expressions.TypeNameOrInfer)) {
      const name = t.findDirectExpression(Expressions.TypeName);
      if (name !== undefined) {
        ret.push(name.getFirstToken());
      }
    }
    return ret;
  }

  private identifiers(obj: ABAPObject): Map<string, {file: IFile, token: AbstractToken}> {
    const ret = new Map<string, {file: IFile, token: AbstractToken}>();
    for (const file of obj.getABAPFiles()) {
      for (const token of file.getTokens(false)) {
        if (!(token instanceof Tokens.Identifier)) {
          continue;
        }
        const name = token.getStr().toUpperCase();
        if (!ret.has(name)) {
          ret.set(name, {file, token});
        }
      }
    }
    return ret;
  }
}
