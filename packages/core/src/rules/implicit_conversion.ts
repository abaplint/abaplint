import {Issue} from "../issue";
import {BasicRuleConfig} from "./_basic_rule_config";
import {IRule, IRuleMetadata, RuleTag} from "./_irule";
import {IObject} from "../objects/_iobject";
import {IRegistry} from "../_iregistry";
import {ABAPObject} from "../objects/_abap_object";
import {ABAPFile} from "../abap/abap_file";
import * as Expressions from "../abap/2_statements/expressions";
import * as Statements from "../abap/2_statements/statements";
import {ExpressionNode, StatementNode, TokenNode} from "../abap/nodes";
import {SyntaxLogic} from "../abap/5_syntax/syntax";
import {Constant as ConstantSyntax} from "../abap/5_syntax/expressions/constant";
import {ReferenceType} from "../abap/5_syntax/_reference";
import {ISpaghettiScope} from "../abap/5_syntax/_spaghetti_scope";
import {IdentifierMeta} from "../abap/types/_typed_identifier";
import {AbstractType} from "../abap/types/basic/_abstract_type";
import {StructureType, TableType} from "../abap/types/basic";
import {Release, releaseAtLeast} from "../version";
import {VirtualPosition} from "../virtual_position";
import {EditHelper} from "../edit_helper";
import {chainType, findTypedIdentifier, typedIdentifierAt} from "./_type_lookup";
import {identicalTypes} from "./_procedure_analysis";
import {literalValue} from "./_literal";
import {elementaryType, isLossless, literalFits} from "./_conversion";

export class ImplicitConversionConf extends BasicRuleConfig {
  /** Report implicit conversions in assignments, "target = source" and "MOVE source TO target" */
  public assignments: boolean = false;
  /** Report implicit conversions in the components of VALUE, "VALUE #( component = source )" */
  public valueComponents: boolean = false;
  /** Do not report conversions that keep every value, eg. from c to a longer c, or from i to int8 */
  public allowLossless: boolean = false;
}

export class ImplicitConversion implements IRule {
  private reg: IRegistry;
  private conf = new ImplicitConversionConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "implicit_conversion",
      title: "Implicit conversion",
      shortDescription: `Reports implicit conversions between elementary types, CONV or EXACT makes them visible`,
      extendedInformation: `ABAP converts between most elementary types without a word in the source, also if the value is rounded or
cut off. Use EXACT where no value may be lost, and CONV where that is impossible or intended. The quick fix inserts CONV, which
keeps the behaviour.

The options assignments and valueComponents are off by default, so the rule reports nothing until one of them is switched on.
The rule redundant_conversion reports a CONV to the type of the target of an assignment, switch off its option assignmentTarget
if assignments is used.

Only data objects and literals are checked as the source. Not reported: literals whose value fits the target, abap_true and
abap_false, substrings, method calls, built-in functions, table expressions, calculations and other expressions, references,
structures, enumerated types, and generic, void and unknown types. There is no quick fix for MOVE, which does not take a CONV,
and for the targets in the middle of "a = b = c".

https://help.sap.com/doc/abapdocu_latest_index_htm/latest/en-US/abenconstructor_expression_conv.html
https://help.sap.com/doc/abapdocu_latest_index_htm/latest/en-US/abenconstructor_expression_exact.html`,
      tags: [RuleTag.Quickfix],
      badExample: `DATA amount TYPE p LENGTH 8 DECIMALS 2.
DATA count TYPE i.
DATA short TYPE c LENGTH 3.
DATA text TYPE string.
count = amount.
short = text.`,
      goodExample: `DATA amount TYPE p LENGTH 8 DECIMALS 2.
DATA count TYPE i.
DATA short TYPE c LENGTH 3.
DATA text TYPE string.
count = EXACT #( amount ).
short = CONV #( text ).`,
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: ImplicitConversionConf) {
    this.conf = conf;
  }

  public initialize(reg: IRegistry) {
    this.reg = reg;
    return this;
  }

  public run(obj: IObject): readonly Issue[] {
    if (!(obj instanceof ABAPObject) || (!this.conf.assignments && !this.conf.valueComponents)) {
      return [];
    } else if (!releaseAtLeast(this.reg.getConfig().getRelease(), Release.v740sp02)
        && !this.reg.getConfig().isOpenABAP()) {
      return [];
    }

    const syntax = new SyntaxLogic(this.reg, obj).run();
    if (syntax.issues.length > 0) {
      return [];
    }

    const issues: Issue[] = [];
    for (const file of obj.getABAPFiles()) {
      for (const statement of file.getStatements()) {
        if (statement.getFirstToken().getStart() instanceof VirtualPosition) {
          continue; // code in macros
        }
        if (this.conf.assignments && statement.get() instanceof Statements.Move) {
          issues.push(...this.checkAssignment(statement, file, syntax.spaghetti));
        }
        if (this.conf.valueComponents) {
          issues.push(...this.checkValues(statement, file, syntax.spaghetti));
        }
      }
    }
    return issues;
  }

////////////////////////////////////////

  private checkAssignment(statement: StatementNode, file: ABAPFile, spaghetti: ISpaghettiScope): Issue[] {
    const targets = statement.findDirectExpressions(Expressions.Target);
    const source = statement.findDirectExpression(Expressions.Source);
    if (targets.length === 0 || source === undefined) {
      return [];
    }

    // not the calculation assignments, the casts, MOVE EXACT and MOVE PERCENTAGE
    const keywords = statement.getChildren()
      .filter(c => c instanceof TokenNode).map(c => c.concatTokens().toUpperCase()).filter(t => t !== ".").join(" ");
    const isMove = keywords === "MOVE TO";
    if (isMove === false && /^=( =)*$/.test(keywords) === false) {
      return [];
    }

    const types = targets.map(t => this.typeOf(t.getChildren(), file, spaghetti));
    const issues = this.checkSource(source, types[types.length - 1], file, spaghetti, isMove === false);
    // "a = b = c" assigns c to b, and then b to a
    for (let i = targets.length - 1; i > 0; i--) {
      if (this.isReported(types[i], types[i - 1])) {
        issues.push(this.buildIssue(file, targets[i], types[i]!, types[i - 1]!, false));
      }
    }
    return issues;
  }

  private checkValues(statement: StatementNode, file: ABAPFile, spaghetti: ISpaghettiScope): Issue[] {
    const issues: Issue[] = [];
    for (const value of statement.findAllExpressionsRecursive(Expressions.Source)) {
      const body = value.findDirectExpression(Expressions.ValueBody);
      const typeToken = value.findDirectExpression(Expressions.TypeNameOrInfer)?.getFirstToken();
      if (body === undefined || typeToken === undefined) {
        continue;
      }
      const scope = spaghetti.lookupPosition(typeToken.getStart(), file.getFilename());
      let type = typedIdentifierAt(scope, typeToken.getStart(), [ReferenceType.InferredType])?.getType();
      if (type instanceof TableType) {
        type = type.getRowType();
      }
      if (!(type instanceof StructureType)) {
        continue;
      }

      const assignments = [...body.findDirectExpressions(Expressions.FieldAssignment)];
      for (const line of body.findDirectExpressions(Expressions.ValueBodyLine)) {
        assignments.push(...line.findDirectExpressions(Expressions.FieldAssignment));
      }
      for (const assignment of assignments) {
        const field = assignment.findDirectExpression(Expressions.FieldSub);
        const source = assignment.findDirectExpression(Expressions.Source);
        if (field !== undefined && source !== undefined) {
          issues.push(...this.checkSource(source, this.componentType(field, type), file, spaghetti, true));
        }
      }
    }
    return issues;
  }

  /** the type of "component" or "component-sub" */
  private componentType(field: ExpressionNode, structure: StructureType): AbstractType | undefined {
    let type: AbstractType | undefined = structure;
    for (const name of field.concatTokens().split("-")) {
      type = type instanceof StructureType ? type.getComponentByName(name) : undefined;
    }
    return type;
  }

  private checkSource(source: ExpressionNode, target: AbstractType | undefined, file: ABAPFile,
                      spaghetti: ISpaghettiScope, fixable: boolean): Issue[] {
    const children = source.getChildren();
    // "ref->*" is a chain followed by the dereference
    const dereferenced = children.length === 2 && children[1].get() instanceof Expressions.Dereference;
    if ((children.length !== 1 && dereferenced === false) || !(children[0] instanceof ExpressionNode)) {
      return [];
    }

    if (children[0].get() instanceof Expressions.Constant) {
      const literal = literalValue(source);
      const to = elementaryType(target);
      if (literal === undefined || to === undefined || literalFits(literal, source.concatTokens().startsWith("`"), to)) {
        return [];
      }
      return [this.buildIssue(file, source, ConstantSyntax.runSyntax(children[0]), to, fixable)];
    } else if (!(children[0].get() instanceof Expressions.FieldChain)
        || /^abap_(true|false|undefined)$/i.test(source.concatTokens())
        // the CONV of a table expression is redundant, like the one of a method call
        || children[0].findDirectExpression(Expressions.TableExpression) !== undefined) {
      return [];
    }

    const type = this.typeOf([...children[0].getChildren(), ...children.slice(1)], file, spaghetti);
    return this.isReported(type, target) ? [this.buildIssue(file, source, type!, target!, fixable)] : [];
  }

  /** the type of the parts of a target or a field chain, undefined if it is not known statically */
  private typeOf(children: readonly (ExpressionNode | TokenNode)[], file: ABAPFile, spaghetti: ISpaghettiScope): AbstractType | undefined {
    const start = children[0].getFirstToken().getStart();
    if (children.length === 1
        && findTypedIdentifier(start, spaghetti, file)?.getMeta().includes(IdentifierMeta.GenericLength)) {
      // a field symbol TYPE c, n, x or p
      return undefined;
    }
    return chainType(children, spaghetti.lookupPosition(start, file.getFilename()), true);
  }

  private isReported(source: AbstractType | undefined, target: AbstractType | undefined): boolean {
    const from = elementaryType(source);
    const to = elementaryType(target);
    return from !== undefined
      && to !== undefined
      && identicalTypes(from, to) === false
      && (this.conf.allowLossless !== true || isLossless(from, to) === false);
  }

  private buildIssue(file: ABAPFile, node: ExpressionNode, source: AbstractType, target: AbstractType, fixable: boolean): Issue {
    const name = (type: AbstractType) => type.toText(0).replace(/`/g, "");
    const message = `Implicit conversion from "${name(source)}" to "${name(target)}", use CONV or EXACT`;
    const start = node.getFirstToken().getStart();
    const end = node.getLastToken().getEnd();
    const fix = fixable ? EditHelper.replaceRange(file, start, end, "CONV #( " + node.concatTokens() + " )") : undefined;
    return Issue.atRange(file, start, end, message, this.getMetadata().key, this.conf.severity, fix);
  }

}
