import * as Expressions from "../abap/2_statements/expressions";
import * as Statements from "../abap/2_statements/statements";
import {ReferenceType} from "../abap/5_syntax/_reference";
import {ISpaghettiScopeNode} from "../abap/5_syntax/_spaghetti_scope";
import {SyntaxLogic} from "../abap/5_syntax/syntax";
import {ABAPFile} from "../abap/abap_file";
import {ExpressionNode, StatementNode} from "../abap/nodes";
import {ObjectReferenceType} from "../abap/types/basic";
import {EditHelper, IEdit} from "../edit_helper";
import {Issue} from "../issue";
import {ABAPObject} from "../objects/_abap_object";
import {IObject} from "../objects/_iobject";
import {IRegistry} from "../_iregistry";
import {VirtualPosition} from "../virtual_position";
import {BasicRuleConfig} from "./_basic_rule_config";
import {IRule, IRuleMetadata, RuleTag} from "./_irule";
import {chainType, resolvedAt} from "./_type_lookup";

export class CreateObjectRedundantTypeConf extends BasicRuleConfig {
}

export class CreateObjectRedundantType implements IRule {
  private reg: IRegistry;
  private conf = new CreateObjectRedundantTypeConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "create_object_redundant_type",
      title: "Redundant TYPE in CREATE OBJECT",
      shortDescription: `Finds CREATE OBJECT with a TYPE that is the same class as the type of the variable`,
      extendedInformation: `Without TYPE the object is created with the class of the reference variable.

Statements inside macros are not reported, and neither are variables or classes whose definition is not known.`,
      tags: [RuleTag.Quickfix],
      badExample: `CLASS lcl_repo DEFINITION.
ENDCLASS.
CLASS lcl_repo IMPLEMENTATION.
ENDCLASS.
DATA lo_repo TYPE REF TO lcl_repo.
CREATE OBJECT lo_repo TYPE lcl_repo.`,
      goodExample: `CLASS lcl_repo DEFINITION.
ENDCLASS.
CLASS lcl_repo IMPLEMENTATION.
ENDCLASS.
DATA lo_repo TYPE REF TO lcl_repo.
CREATE OBJECT lo_repo.`,
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: CreateObjectRedundantTypeConf) {
    this.conf = conf;
  }

  public initialize(reg: IRegistry) {
    this.reg = reg;
    return this;
  }

  public run(obj: IObject): readonly Issue[] {
    if (!(obj instanceof ABAPObject)) {
      return [];
    }

    const syntax = new SyntaxLogic(this.reg, obj).run();
    if (syntax.issues.length > 0) {
      return [];
    }

    const issues: Issue[] = [];
    for (const file of obj.getABAPFiles()) {
      for (const statement of file.getStatements()) {
        if (!(statement.get() instanceof Statements.CreateObject)
            || statement.getFirstToken().getStart() instanceof VirtualPosition) {
          continue;
        }
        const target = statement.findDirectExpression(Expressions.Target);
        const className = statement.findDirectExpression(Expressions.ClassName);
        if (target === undefined || className === undefined) {
          continue;
        }
        const scope = syntax.spaghetti.lookupPosition(statement.getFirstToken().getStart(), file.getFilename());
        if (this.isSameClass(target, className, scope)) {
          const message = `TYPE ${className.concatTokens()} is redundant, the variable already has this type`;
          issues.push(Issue.atToken(file, className.getFirstToken(), message, this.getMetadata().key,
                                    this.conf.severity, this.buildFix(file, statement, className)));
        }
      }
    }

    return issues;
  }

  private isSameClass(target: ExpressionNode, className: ExpressionNode, scope: ISpaghettiScopeNode | undefined): boolean {
    const targetType = chainType(target.getChildren(), scope);
    const created = resolvedAt(scope, className.getFirstToken().getStart(), [ReferenceType.ObjectOrientedReference]);
    if (!(targetType instanceof ObjectReferenceType) || created === undefined) {
      return false;
    }
    return targetType.getIdentifierName().toUpperCase() === created.getName().toUpperCase();
  }

  /** Deletes "TYPE name" and the whitespace in front of it, no fix if there is a comment or pragma in between */
  private buildFix(file: ABAPFile, statement: StatementNode, className: ExpressionNode): IEdit | undefined {
    const tokens = statement.getTokens();
    const last = className.getLastToken();
    const index = tokens.findIndex(t => t.getStart().equals(className.getFirstToken().getStart()));
    const previous = tokens[index - 2];
    const between = file.getTokens().filter(t => t.getStart().isAfter(previous.getEnd()) && t.getStart().isBefore(last.getEnd()));
    // "TYPE" and the class name, a namespaced name is several tokens
    if (between.length !== 1 + className.getAllTokens().length) {
      return undefined;
    }
    return EditHelper.deleteRange(file, previous.getEnd(), last.getEnd());
  }
}
