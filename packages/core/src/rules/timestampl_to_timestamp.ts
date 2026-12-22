import * as Expressions from "../abap/2_statements/expressions";
import * as Statements from "../abap/2_statements/statements";
import {ExpressionNode} from "../abap/nodes";
import {ReferenceType} from "../abap/5_syntax/_reference";
import {ISpaghettiScope} from "../abap/5_syntax/_spaghetti_scope";
import {SyntaxLogic} from "../abap/5_syntax/syntax";
import {IdentifierMeta} from "../abap/types/_typed_identifier";
import {MethodDefinition} from "../abap/types";
import {AbstractType} from "../abap/types/basic/_abstract_type";
import {PackedType, StructureType, TableType, VoidType} from "../abap/types/basic";
import {ABAPFile} from "../abap/abap_file";
import {Issue} from "../issue";
import {ABAPObject} from "../objects/_abap_object";
import {IObject} from "../objects/_iobject";
import {IRegistry} from "../_iregistry";
import {BasicRuleConfig} from "./_basic_rule_config";
import {IRule, IRuleMetadata} from "./_irule";
import {chainType, resolvedAt, typedIdentifierAt} from "./_type_lookup";

export class TimestamplToTimestampConf extends BasicRuleConfig {
}

// DDIC names of the two time stamp types, used when the DDIC objects are not known and the types are void
const LONG_NAMES = ["TIMESTAMPL", "TZNTSTMPL"];
const SHORT_NAMES = ["TIMESTAMP", "TZNTSTMPS"];

export class TimestamplToTimestamp implements IRule {
  private reg: IRegistry;
  private conf = new TimestamplToTimestampConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "timestampl_to_timestamp",
      title: "Long time stamp assigned to short time stamp",
      shortDescription: `Reports the assignment of a long time stamp to a short time stamp, which rounds to second 60`,
      extendedInformation: `Assigning a long time stamp, type p LENGTH 11 DECIMALS 7 like TIMESTAMPL, to a short
time stamp, type p LENGTH 8 DECIMALS 0 like TIMESTAMP, rounds the fraction of the second. 20240101235959.9999999
becomes 20240101235960, which is not a valid time stamp. Use cl_abap_tstmp=>move_to_short( ), which truncates.

Reported, decided on the types of source and target:

* target = source.
* a component of a VALUE expression, VALUE #( ts = source )
* an actual parameter passed by value in a method call, zcl_foo=>bar( iv_ts = source )

where source is a variable, a component or a functional method call returning a long time stamp.

When the DDIC types are not known, the void types TIMESTAMPL and TZNTSTMPL are taken as long, and
TIMESTAMP and TZNTSTMPS as short time stamps. A packed type named TIMESTAMPL or TZNTSTMPL is long whatever its
decimals, dependencies with a domain without DECIMALS give it p LENGTH 11 DECIMALS 0.

Not reported: CONV, cl_abap_tstmp=>move_to_short( ), other packed types, unknown or void types of other names,
and objects with syntax errors.`,
      tags: [],
      badExample: `DATA lv_long TYPE timestampl.
DATA lv_short TYPE timestamp.
GET TIME STAMP FIELD lv_long.
lv_short = lv_long.`,
      goodExample: `DATA lv_long TYPE timestampl.
DATA lv_short TYPE timestamp.
GET TIME STAMP FIELD lv_long.
lv_short = cl_abap_tstmp=>move_to_short( lv_long ).`,
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: TimestamplToTimestampConf) {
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
      const structure = file.getStructure();
      if (structure === undefined) {
        continue;
      }

      for (const statement of structure.findAllStatementNodes()) {
        if (!(statement.get() instanceof Statements.Move)) {
          continue;
        }
        // "target = source.", not MOVE, "?=", calculation assignments or chained assignments
        const children = statement.getChildren();
        const target = children[0];
        const source = children[2];
        if (children.length !== 4
            || !(target instanceof ExpressionNode)
            || !(target.get() instanceof Expressions.Target)
            || target.findDirectExpression(Expressions.InlineData) !== undefined
            || children[1].concatTokens() !== "="
            || !(source instanceof ExpressionNode)) {
          continue;
        }
        const scope = syntax.spaghetti.lookupPosition(target.getFirstToken().getStart(), file.getFilename());
        this.check(issues, file, chainType(target.getChildren(), scope), source, syntax.spaghetti);
      }

      for (const value of structure.findAllExpressionsRecursive(Expressions.Source)) {
        if (value.getFirstToken().getStr().toUpperCase() === "VALUE") {
          this.checkValue(issues, file, value, syntax.spaghetti);
        }
      }

      for (const call of structure.findAllExpressionsRecursive(Expressions.MethodCall)) {
        this.checkCall(issues, file, call, syntax.spaghetti);
      }
    }

    return issues;
  }

  /////////////////////////////////

  private checkValue(issues: Issue[], file: ABAPFile, value: ExpressionNode, spaghetti: ISpaghettiScope) {
    const typeExpression = value.findDirectExpression(Expressions.TypeNameOrInfer);
    const body = value.findDirectExpression(Expressions.ValueBody);
    if (typeExpression === undefined || body === undefined) {
      return;
    }
    const scope = spaghetti.lookupPosition(typeExpression.getFirstToken().getStart(), file.getFilename());
    const type = typedIdentifierAt(scope, typeExpression.getFirstToken().getStart(), [ReferenceType.InferredType])?.getType();
    const row = type instanceof TableType ? type.getRowType() : type;

    const assignments: {assignment: ExpressionNode, structure: AbstractType | undefined}[] = [];
    for (const assignment of body.findDirectExpressions(Expressions.FieldAssignment)) {
      assignments.push({assignment, structure: row});
    }
    for (const line of body.findDirectExpressions(Expressions.ValueBodyLine)) {
      for (const assignment of line.findDirectExpressions(Expressions.FieldAssignment)) {
        assignments.push({assignment, structure: type instanceof TableType ? row : undefined});
      }
    }

    for (const {assignment, structure} of assignments) {
      const field = assignment.findDirectExpression(Expressions.FieldSub);
      const source = assignment.findDirectExpression(Expressions.Source);
      if (field === undefined || source === undefined) {
        continue;
      }
      let target: AbstractType | undefined = structure;
      for (const name of field.concatTokens().split("-")) {
        target = target instanceof StructureType ? target.getComponentByName(name) : undefined;
      }
      this.check(issues, file, target, source, spaghetti);
    }
  }

  private checkCall(issues: Issue[], file: ABAPFile, call: ExpressionNode, spaghetti: ISpaghettiScope) {
    const name = call.findDirectExpression(Expressions.MethodName);
    const param = call.findDirectExpression(Expressions.MethodCallParam);
    if (name === undefined || param === undefined) {
      return;
    }
    const scope = spaghetti.lookupPosition(name.getFirstToken().getStart(), file.getFilename());
    const method = resolvedAt(scope, name.getFirstToken().getStart(), [ReferenceType.MethodReference]);
    if (!(method instanceof MethodDefinition)) {
      return;
    }
    const parameters = method.getParameters();

    const actuals: {name: string | undefined, source: ExpressionNode}[] = [];
    const single = param.findDirectExpression(Expressions.Source);
    if (single !== undefined) {
      actuals.push({name: parameters.getDefaultImporting(), source: single});
    }
    const list = param.findDirectExpression(Expressions.ParameterListS)
      ?? param.findDirectExpression(Expressions.MethodParameters)?.findDirectExpression(Expressions.ParameterListS);
    for (const p of list?.findDirectExpressions(Expressions.ParameterS) ?? []) {
      const source = p.findDirectExpression(Expressions.Source);
      if (source !== undefined) {
        actuals.push({name: p.findDirectExpression(Expressions.ParameterName)?.concatTokens(), source});
      }
    }

    for (const actual of actuals) {
      const formal = parameters.getImporting().find(i => i.getName().toUpperCase() === actual.name?.toUpperCase());
      // passing by reference requires compatible types, only passing by value converts
      if (formal === undefined || formal.getMeta().includes(IdentifierMeta.PassByValue) === false) {
        continue;
      }
      this.check(issues, file, formal.getType(), actual.source, spaghetti);
    }
  }

  private check(issues: Issue[], file: ABAPFile, target: AbstractType | undefined,
                source: ExpressionNode, spaghetti: ISpaghettiScope) {
    if (this.isShort(target) === false || this.isLong(this.sourceType(source, file, spaghetti)) === false) {
      return;
    }
    const message = "Long time stamp assigned to short time stamp, rounds to second 60, use cl_abap_tstmp=>move_to_short( )";
    issues.push(Issue.atRange(file, source.getFirstToken().getStart(), source.getLastToken().getEnd(),
                              message, this.getMetadata().key, this.conf.severity));
  }

  /** the type of a source which is only a field chain or a functional method call, else undefined */
  private sourceType(source: ExpressionNode, file: ABAPFile, spaghetti: ISpaghettiScope): AbstractType | undefined {
    const children = source.getChildren();
    const only = children[0];
    if (children.length !== 1 || !(only instanceof ExpressionNode)) {
      return undefined;
    }
    const scope = spaghetti.lookupPosition(only.getFirstToken().getStart(), file.getFilename());
    if (only.get() instanceof Expressions.FieldChain) {
      return chainType(only.getChildren(), scope);
    } else if (only.get() instanceof Expressions.MethodCallChain) {
      const last = only.getChildren()[only.getChildren().length - 1];
      const name = last instanceof ExpressionNode && last.get() instanceof Expressions.MethodCall
        ? last.findDirectExpression(Expressions.MethodName) : undefined;
      if (name === undefined) {
        return undefined;
      }
      const method = resolvedAt(scope, name.getFirstToken().getStart(), [ReferenceType.MethodReference]);
      return method instanceof MethodDefinition ? method.getParameters().getReturning()?.getType() : undefined;
    }
    return undefined;
  }

  private isLong(type: AbstractType | undefined): boolean {
    if (type instanceof PackedType && type.getLength() === 11 && type.getDecimals() === 7) {
      return true;
    }
    // also a packed type of the name, a domain without its DECIMALS gives TIMESTAMPL as p LENGTH 11 DECIMALS 0
    return (type instanceof VoidType || type instanceof PackedType)
      && LONG_NAMES.includes(type.getQualifiedName()?.toUpperCase() ?? "");
  }

  private isShort(type: AbstractType | undefined): boolean {
    if (type instanceof PackedType) {
      return type.getLength() === 8 && type.getDecimals() === 0;
    }
    return type instanceof VoidType && SHORT_NAMES.includes(type.getQualifiedName()?.toUpperCase() ?? "");
  }
}
