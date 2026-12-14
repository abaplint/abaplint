import * as Expressions from "../abap/2_statements/expressions";
import * as Statements from "../abap/2_statements/statements";
import {BasicRuleConfig} from "./_basic_rule_config";
import {Issue} from "../issue";
import {IRegistry} from "../_iregistry";
import {IRuleMetadata, RuleTag, IRule} from "./_irule";
import {LanguageVersion, Release, releaseAtLeast} from "../version";
import {IObject} from "../objects/_iobject";
import {ABAPObject} from "../objects/_abap_object";
import {SyntaxLogic} from "../abap/5_syntax/syntax";
import {ISpaghettiScopeNode} from "../abap/5_syntax/_spaghetti_scope";
import {IdentifierMeta, TypedIdentifier} from "../abap/types/_typed_identifier";
import {GenericObjectReferenceType, ObjectReferenceType} from "../abap/types/basic";
import {AbstractType} from "../abap/types/basic/_abstract_type";
import {IMethodDefinition} from "../abap/types/_method_definition";
import {ScopeType} from "../abap/5_syntax/_scope_type";
import {AbstractToken} from "../abap/1_lexer/tokens/abstract_token";
import {ReferenceType} from "../abap/5_syntax/_reference";
import {Identifier} from "../abap/4_file_information/_identifier";
import {EditHelper, IEdit} from "../edit_helper";
import {ExpressionNode, StatementNode} from "../abap/nodes";

interface IVariableReference {
  position: Identifier,
  resolved: Identifier
}

export class PreferInlineConf extends BasicRuleConfig {

}

export class PreferInline implements IRule {
  private reg: IRegistry;
  private conf = new PreferInlineConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "prefer_inline",
      title: "Prefer Inline Declarations",
      shortDescription: `Prefer inline to up-front declarations.`,
      extendedInformation: `EXPERIMENTAL

Activates if language version is v740sp02 or above.

Variables must be local(METHOD or FORM).

No generic or void typed variables. No syntax errors.

First position used must be a full/pure write.

Move statment is not a cast(?=)

https://github.com/SAP/styleguides/blob/main/clean-abap/CleanABAP.md#prefer-inline-to-up-front-declarations`,
      tags: [RuleTag.Styleguide, RuleTag.Upport, RuleTag.Experimental, RuleTag.Quickfix],
      badExample: `DATA foo TYPE i.
foo = 2.
DATA percentage TYPE decfloat34.
percentage = ( comment_number / abs_statement_number ) * 100.`,
      goodExample: `DATA(foo) = 2.
DATA(percentage) = CONV decfloat34( comment_number / abs_statement_number ) * 100.`,
    };
  }

  public getConfig() {
    return this.conf;
  }

  public initialize(reg: IRegistry) {
    this.reg = reg;
    return this;
  }

  public setConfig(conf: PreferInlineConf): void {
    this.conf = conf;
  }

  public run(obj: IObject): readonly Issue[] {

    if (obj.getType() === "INTF") {
      return [];
    }

    if (!releaseAtLeast(this.reg.getConfig().getRelease(), Release.v740sp02)
        && this.reg.getConfig().getLanguageVersion() !== LanguageVersion.Cloud) {
      return [];
    } else if (!(obj instanceof ABAPObject)) {
      return [];
    }

    const run = new SyntaxLogic(this.reg, obj).run();
    if (run.issues.length > 0) {
      return [];
    }
    const scopes = this.findScopeCandidates(run.spaghetti.getTop());

    const ret: Issue[] = [];
    for (const s of scopes) {
      ret.push(...this.analyzeScope(s, obj));
    }

    return ret;
  }

///////////////////////////

  private analyzeScope(node: ISpaghettiScopeNode, obj: ABAPObject): Issue[] {
    const ret: Issue[] = [];

    const vars = node.getData().vars;
    for (const name in vars) {
      const identifier = vars[name];
      if (this.isLocalDefinition(node, identifier) === false
          || identifier.getMeta().includes(IdentifierMeta.InlineDefinition)
          || identifier.getMeta().includes(IdentifierMeta.FormParameter)) {
        continue;
      } else if (identifier.getType().isGeneric() === true) {
        continue;
      } else if (identifier.getType().containsVoid() === true) {
        continue;
      }

      const write = this.firstUseIsWrite(node, identifier);
      if (write === undefined) {
        continue;
      }

      // check that it is a pure write, eg not sub component assignment
      const next = this.findNextToken(write, obj);
      if (next === undefined) {
        continue;
      } else if (next?.getStart().equals(write.position.getEnd()) && next.getStr() !== "." && next.getStr() !== ",") {
        continue;
      }
      const file = obj.getABAPFileByName(identifier.getFilename());
      const writeStatement = EditHelper.findStatement(next, file);
      if (writeStatement === undefined) {
        continue;
      }
      const statementType = writeStatement?.get();
      if (statementType === undefined) {
        continue;
      } else if (this.statementHasGenericRead(node, writeStatement)) {
        continue;
      }

      // for now only allow some specific target statements, todo refactor
      if (!(statementType instanceof Statements.Move
          || statementType instanceof Statements.Catch
          || statementType instanceof Statements.ReadTable
          || statementType instanceof Statements.Loop)
          || writeStatement?.concatTokens()?.includes("?=")
          || writeStatement?.concatTokens()?.includes(" #(")) {
        continue;
      }
      if (statementType instanceof Statements.Move
          && this.moveChangesReferenceType(node, writeStatement, identifier)) {
        continue;
      }

      const statement = EditHelper.findStatement(identifier.getToken(), file);
      const concat = statement?.concatTokens().toUpperCase();
      if (concat?.includes("BEGIN OF")) {
        continue;
      }
      let fix: IEdit | undefined = undefined;
      if (file && statement) {
        const fix1 = EditHelper.deleteStatement(file, statement);
        const name = identifier.getName();
        const replace = name.startsWith("<") ? "FIELD-SYMBOL(" + name + ")" : "DATA(" + name + ")";
        const fix2 = EditHelper.replaceRange(file, write.position.getStart(), write.position.getEnd(), replace);
        fix = EditHelper.merge(fix1, fix2);
      }
      const message = this.getMetadata().title + ", " + name;
      ret.push(Issue.atIdentifier(identifier, message, this.getMetadata().key, this.conf.severity, fix));
    }

    return ret;
  }

////////////////////////

  private findNextToken(ref: IVariableReference, obj: ABAPObject): AbstractToken | undefined {

    const file = obj.getABAPFileByName(ref.resolved.getFilename());
    if (file === undefined) {
      return undefined;
    }

    for (const t of file.getTokens()) {
      if (t.getStart().isAfter(ref.position.getEnd())) {
        return t;
      }
    }

    return undefined;
  }

  private firstUseIsWrite(node: ISpaghettiScopeNode, identifier: TypedIdentifier): IVariableReference | undefined {
// assumption: variables are local, so only the current scope must be searched

    for (const r of node.getData().references) {
      if (r.referenceType === ReferenceType.TypeReference
          && r.resolved?.getStart().equals(identifier.getStart()) === true) {
        return undefined;
      }
    }

    let firstRead: IVariableReference | undefined = undefined;
    for (const r of node.getData().references) {
      if (r.referenceType !== ReferenceType.DataReadReference
          || r.resolved?.getStart().equals(identifier.getStart()) === false) {
        continue;
      }
      if (r.resolved) {
        firstRead = {position: r.position, resolved: r.resolved};
        break;
      }
    }

    let firstWrite: IVariableReference | undefined = undefined;
    for (const w of node.getData().references) {
      if (w.referenceType !== ReferenceType.DataWriteReference
          || w.resolved?.getStart().equals(identifier.getStart()) === false) {
        continue;
      }
      if (w.resolved) {
        firstWrite = {position: w.position, resolved: w.resolved};
        break;
      }
    }

    if (firstRead === undefined) {
      return firstWrite;
    } else if (firstWrite === undefined) {
      return undefined;
    } else if (firstWrite.position.getStart().getRow() === firstRead.position.getStart().getRow()) {
// if the same statement both reads and write the same variable
// note that currently just the line number is compared, this is not correct, it should check if its the same statement
      return undefined;
    } else if (firstWrite.position.getStart().isBefore(firstRead.position.getStart())) {
      return firstWrite;
    }
    return undefined;
  }

  private moveChangesReferenceType(
    node: ISpaghettiScopeNode,
    writeStatement: StatementNode,
    identifier: TypedIdentifier): boolean {

    const targetType = identifier.getType();
    if (!(targetType instanceof ObjectReferenceType) && !(targetType instanceof GenericObjectReferenceType)) {
      return false;
    }

    const source = writeStatement.findDirectExpression(Expressions.Source);
    const children = source?.getChildren();
    if (!children || children.length !== 1) {
      return false;
    }
    const child = children[0];
    if (!(child instanceof ExpressionNode)) {
      return false;
    }

    const differsFromTargetName = (rhsName: string | undefined): boolean => {
      if (!rhsName) {
        return false;
      }
      const upper = rhsName.toUpperCase();
      if (targetType instanceof GenericObjectReferenceType) {
        return upper !== "OBJECT";
      }
      return upper !== targetType.getIdentifierName().toUpperCase();
    };

    const differsFromTargetType = (rhsType: AbstractType | undefined): boolean => {
      if (!rhsType) {
        return false;
      }
      if (targetType instanceof GenericObjectReferenceType) {
        return !(rhsType instanceof GenericObjectReferenceType);
      }
      return !(rhsType instanceof ObjectReferenceType)
        || rhsType.getIdentifierName().toUpperCase() !== targetType.getIdentifierName().toUpperCase();
    };

    const checkNewOrCast = (expr: ExpressionNode): boolean => {
      const typeName = expr.findDirectExpression(Expressions.TypeNameOrInfer)?.concatTokens();
      if (typeName === "#") {
        return true;
      }
      return differsFromTargetName(typeName);
    };

    const exprType = child.get();
    if (exprType instanceof Expressions.NewObject || exprType instanceof Expressions.Cast) {
      return checkNewOrCast(child);
    }

    if (exprType instanceof Expressions.FieldChain) {
      const lastPos = child.getLastToken().getStart();
      for (const r of node.getData().references) {
        if (r.referenceType === ReferenceType.DataReadReference
            && r.resolved instanceof TypedIdentifier
            && r.position.getStart().equals(lastPos)) {
          return differsFromTargetType(r.resolved.getType());
        }
      }
      return false;
    }

    if (exprType instanceof Expressions.MethodCallChain) {
      const chainChildren = child.getChildren();
      const firstChild = chainChildren[0];
      if (chainChildren.length === 1 && firstChild instanceof ExpressionNode
          && (firstChild.get() instanceof Expressions.NewObject || firstChild.get() instanceof Expressions.Cast)) {
        return checkNewOrCast(firstChild);
      }
      const start = child.getFirstToken().getStart();
      const end = child.getLastToken().getEnd();
      let lastMethod: IMethodDefinition | undefined = undefined;
      for (const r of node.getData().references) {
        if (r.referenceType === ReferenceType.MethodReference
            && !r.position.getStart().isBefore(start)
            && !r.position.getStart().isAfter(end)) {
          lastMethod = r.resolved as IMethodDefinition;
        }
      }
      const retType = lastMethod?.getParameters?.()?.getReturning?.()?.getType();
      return differsFromTargetType(retType);
    }

    return false;
  }

  private statementHasGenericRead(node: ISpaghettiScopeNode, statement: StatementNode): boolean {
    for (const ref of node.getData().references) {
      if (ref.referenceType !== ReferenceType.DataReadReference
          || ref.resolved === undefined
          || statement.includesToken(ref.position.getToken()) === false
          || !(ref.resolved instanceof TypedIdentifier)) {
        continue;
      } else if (ref.resolved.getType().isGeneric() === true
          || ref.resolved.getType().containsVoid() === true) {
        return true;
      }
    }

    return false;
  }

  private isLocalDefinition(node: ISpaghettiScopeNode, identifier: TypedIdentifier): boolean {
    const {start, end} = node.calcCoverage();

    if (identifier.getStart().isAfter(start) && identifier.getStart().isBefore(end)) {
      return true;
    } else {
      return false;
    }
  }

  private findScopeCandidates(node: ISpaghettiScopeNode): ISpaghettiScopeNode[] {

    if (node.getIdentifier().stype === ScopeType.Form
        || node.getIdentifier().stype === ScopeType.Method) {
      return [node];
    }

    let ret: ISpaghettiScopeNode[] = [];
    for (const c of node.getChildren()) {
      ret = ret.concat(this.findScopeCandidates(c));
    }
    return ret;
  }

}