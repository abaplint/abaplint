import * as Expressions from "../abap/2_statements/expressions";
import {ReferenceType} from "../abap/5_syntax/_reference";
import {ISpaghettiScopeNode} from "../abap/5_syntax/_spaghetti_scope";
import {SyntaxLogic} from "../abap/5_syntax/syntax";
import {ABAPFile} from "../abap/abap_file";
import {ExpressionNode} from "../abap/nodes";
import {MethodDefinition} from "../abap/types";
import {GenericObjectReferenceType, ObjectReferenceType} from "../abap/types/basic";
import {AbstractType} from "../abap/types/basic/_abstract_type";
import {EditHelper} from "../edit_helper";
import {Issue} from "../issue";
import {ABAPObject} from "../objects/_abap_object";
import {IObject} from "../objects/_iobject";
import {IRegistry} from "../_iregistry";
import {VirtualPosition} from "../virtual_position";
import {BasicRuleConfig} from "./_basic_rule_config";
import {IRule, IRuleMetadata, RuleTag} from "./_irule";
import {chainType, resolvedAt} from "./_type_lookup";

export class PreferIsBoundConf extends BasicRuleConfig {
}

export class PreferIsBound implements IRule {
  private reg: IRegistry;
  private conf = new PreferIsBoundConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "prefer_is_bound",
      title: "Prefer IS BOUND to IS NOT INITIAL",
      shortDescription: `Finds object references checked with IS INITIAL, use IS BOUND instead`,
      extendedInformation: `For object references "IS NOT INITIAL" and "IS BOUND" give the same result.

Data references are not reported, a data reference which is not initial can be unbound, so the two conditions are not
equivalent. Operands whose type is not known are not reported either.`,
      tags: [RuleTag.Styleguide, RuleTag.Quickfix],
      badExample: `DATA ref TYPE REF TO object.
IF ref IS INITIAL.
ENDIF.
IF ref IS NOT INITIAL.
ENDIF.`,
      goodExample: `DATA ref TYPE REF TO object.
IF ref IS NOT BOUND.
ENDIF.
IF ref IS BOUND.
ENDIF.`,
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: PreferIsBoundConf) {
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
        for (const compare of statement.findAllExpressionsRecursive(Expressions.Compare)) {
          const source = compare.findDirectExpression(Expressions.Source);
          if (source === undefined || compare.getLastToken().getStr().toUpperCase() !== "INITIAL") {
            continue;
          }
          const scope = syntax.spaghetti.lookupPosition(source.getFirstToken().getStart(), file.getFilename());
          const type = this.operandType(source, scope);
          if (type instanceof ObjectReferenceType || type instanceof GenericObjectReferenceType) {
            issues.push(this.issue(file, compare));
          }
        }
      }
    }

    return issues;
  }

  private issue(file: ABAPFile, compare: ExpressionNode): Issue {
    // "IS INITIAL" or "IS NOT INITIAL"
    const tokens = compare.getAllTokens();
    const last = tokens[tokens.length - 1];
    const negated = tokens[tokens.length - 2].getStr().toUpperCase() === "NOT";
    const first = negated ? tokens[tokens.length - 2] : last;
    const replacement = negated ? "BOUND" : "NOT BOUND";

    // no fix inside macros, or if there can be a comment between the tokens
    const fixable = !(first.getStart() instanceof VirtualPosition) && first.getRow() === last.getRow();
    const fix = fixable ? EditHelper.replaceRange(file, first.getStart(), last.getEnd(), replacement) : undefined;
    return Issue.atRange(file, first.getStart(), last.getEnd(), `Use IS ${replacement} for object references`,
                         this.getMetadata().key, this.conf.severity, fix);
  }

  private operandType(source: ExpressionNode, scope: ISpaghettiScopeNode | undefined): AbstractType | undefined {
    const children = source.getChildren();
    const operand = children[0];
    if (children.length !== 1 || !(operand instanceof ExpressionNode)) {
      return undefined;
    } else if (operand.get() instanceof Expressions.FieldChain) {
      return chainType(operand.getChildren(), scope);
    } else if (operand.get() instanceof Expressions.MethodCallChain) {
      const call = operand.getLastChild();
      const name = call instanceof ExpressionNode && call.get() instanceof Expressions.MethodCall
        ? call.findDirectExpression(Expressions.MethodName)?.getFirstToken() : undefined;
      const method = name && resolvedAt(scope, name.getStart(), [ReferenceType.MethodReference]);
      return method instanceof MethodDefinition ? method.getParameters().getReturning()?.getType() : undefined;
    }
    return undefined;
  }
}
