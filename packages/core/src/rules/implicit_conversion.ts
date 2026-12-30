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
import {AbstractToken} from "../abap/1_lexer/tokens/abstract_token";
import {ISpaghettiScope} from "../abap/5_syntax/_spaghetti_scope";
import {IdentifierMeta, TypedIdentifier} from "../abap/types/_typed_identifier";
import {IMethodParameters} from "../abap/types/_method_parameters";
import {ClassDefinition, FunctionModuleParameterDirection, MethodDefinition} from "../abap/types";
import {AbstractType} from "../abap/types/basic/_abstract_type";
import {DecFloat34Type, PackedType, StructureType, TableType} from "../abap/types/basic";
import {Release, releaseAtLeast} from "../version";
import {VirtualPosition} from "../virtual_position";
import {EditHelper} from "../edit_helper";
import {findConstructor, methodReferences, positionKey, resolvedAt, typedIdentifierAt} from "./_type_lookup";
import {asNumber, dateOrTime, IOperand, OperandTypes} from "./_operand_type";
import {FunctionModuleIndex} from "./_function_modules";
import {splitComparison} from "./_compare";
import {identicalTypes} from "./_procedure_analysis";
import {literalValue} from "./_literal";
import {elementaryType, isLossless, literalFits} from "./_conversion";

export class ImplicitConversionConf extends BasicRuleConfig {
  /** Report implicit conversions in assignments, "target = source" and "MOVE source TO target" */
  public assignments: boolean = false;
  /** Report implicit conversions in the components of VALUE, "VALUE #( component = source )" */
  public valueComponents: boolean = false;
  /** Report actual parameters of another type than the parameter, in method calls, constructor calls and CALL FUNCTION */
  public parameters: boolean = false;
  /** Report comparisons of operands with different types, also in CASE and SWITCH */
  public comparisons: boolean = false;
  /** Report calculations with operands of different types */
  public calculations: boolean = false;
  /** Do not report conversions that keep every value, eg. from c to a longer c, or from i to int8 */
  public allowLossless: boolean = false;
}

export class ImplicitConversion implements IRule {
  private reg: IRegistry;
  private functionModules: FunctionModuleIndex;
  private conf = new ImplicitConversionConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "implicit_conversion",
      title: "Implicit conversion",
      shortDescription: `Reports implicit conversions between elementary types, CONV or EXACT makes them visible`,
      extendedInformation: `ABAP converts between most elementary types without a word in the source, also if the value is rounded or
cut off. Use EXACT where no value may be lost, and CONV where that is impossible or intended. The quick fix inserts CONV, which
keeps the behaviour.

All options are off by default, so the rule reports nothing until one of them is switched on.
The rule redundant_conversion reports a CONV to the type of the target of an assignment, switch off its option assignmentTarget
if assignments is used.

In assignments and VALUE only data objects and literals are checked as the source, not method calls, calculations and other
expressions. There is no quick fix for MOVE, which does not take a CONV, and for the targets in the middle of "a = b = c".

With option parameters, also the results of method calls, built-in functions, calculations and string expressions are checked,
these are converted when they are passed to a method. A function module does not convert at all, the call fails if the types
differ, so allowLossless does not matter there. The quick fix uses the type of the parameter, "CONV type( )". Checked are the
parameters behind EXPORTING of function modules in the registry, as in the rule function_parameter_type.

With the options comparisons and calculations all operands must have the same type. There is no quick fix, as it is up to the
developer which operand is converted, and to which type. Calculations with dates and times are fine where the result is a
date, a time or a number of days or seconds: "date + 1", "date - 7" and "date2 - date1", with a number of type i. Reported are
"date1 + date2", "date * 2", "1 - date", "date - time" and numbers of other types. "time + 3600" is not reported, but note that
a time starts again at midnight, without a sign that a day has passed: use utclong for elapsed time, and "date + 1" for the
next calendar day. Not checked: exponents, bit expressions, operators for character strings like CS and CP, IN, the
conditions behind WHERE, and table keys.

Never reported: literals whose value fits the other type, abap_true and abap_false, substrings, references, structures,
enumerated types, and generic, void and unknown types.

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
    this.functionModules = new FunctionModuleIndex(reg);
    return this;
  }

  public run(obj: IObject): readonly Issue[] {
    if (!(obj instanceof ABAPObject) || this.isOff()) {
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
      const types = new OperandTypes(file, syntax.spaghetti);
      const methods = this.conf.parameters ? methodReferences(syntax.spaghetti.getTop(), file.getFilename()) : undefined;
      const cases: (IOperand | undefined)[] = [];
      for (const statement of file.getStatements()) {
        if (statement.getFirstToken().getStart() instanceof VirtualPosition) {
          continue; // code in macros
        }
        if (this.conf.assignments && statement.get() instanceof Statements.Move) {
          issues.push(...this.checkAssignment(statement, file, types));
        }
        if (this.conf.valueComponents) {
          issues.push(...this.checkValues(statement, file, syntax.spaghetti, types));
        }
        if (methods !== undefined) {
          issues.push(...this.checkMethodCalls(statement, file, methods, types));
          issues.push(...this.checkConstructorCalls(statement, file, syntax.spaghetti, types));
          issues.push(...this.checkFunctionCall(statement, file, types));
        }
        if (this.conf.comparisons) {
          issues.push(...this.checkComparisons(statement, file, types));
          issues.push(...this.checkCase(statement, file, types, cases));
        }
        if (this.conf.calculations) {
          issues.push(...this.checkCalculations(statement, file, types));
        }
      }
    }
    return issues;
  }

////////////////////////////////////////

  private isOff(): boolean {
    return !this.conf.assignments && !this.conf.valueComponents && !this.conf.parameters
      && !this.conf.comparisons && !this.conf.calculations;
  }

  private checkAssignment(statement: StatementNode, file: ABAPFile, operands: OperandTypes): Issue[] {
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

    const types = targets.map(t => operands.typeOfChain(t.getChildren()));
    const issues = this.checkSource(source, types[types.length - 1], file, operands, isMove === false);
    // "a = b = c" assigns c to b, and then b to a
    for (let i = targets.length - 1; i > 0; i--) {
      if (this.isReported(types[i], types[i - 1])) {
        issues.push(this.buildIssue(file, targets[i], types[i]!, types[i - 1]!, false));
      }
    }
    return issues;
  }

  private checkValues(statement: StatementNode, file: ABAPFile, spaghetti: ISpaghettiScope, operands: OperandTypes): Issue[] {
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
          issues.push(...this.checkSource(source, this.componentType(field, type), file, operands, true));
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
                      operands: OperandTypes, fixable: boolean): Issue[] {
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

    const type = operands.typeOfChain([...children[0].getChildren(), ...children.slice(1)]);
    return this.isReported(type, target) ? [this.buildIssue(file, source, type!, target!, fixable)] : [];
  }

  private isReported(source: AbstractType | undefined, target: AbstractType | undefined): boolean {
    const from = elementaryType(source);
    const to = elementaryType(target);
    return from !== undefined
      && to !== undefined
      && identicalTypes(from, to) === false
      && (this.conf.allowLossless !== true || isLossless(from, to) === false);
  }

  private checkMethodCalls(statement: StatementNode, file: ABAPFile, methods: Map<string, MethodDefinition>,
                           operands: OperandTypes): Issue[] {
    const issues: Issue[] = [];
    const check = (name: AbstractToken | undefined, call: ExpressionNode | undefined) => {
      const method = name ? methods.get(positionKey(name.getStart())) : undefined;
      if (method !== undefined && call !== undefined) {
        issues.push(...this.checkArguments(call, method.getParameters(), file, operands));
      }
    };

    for (const call of statement.findAllExpressionsRecursive(Expressions.MethodCall)) {
      check(call.findDirectExpression(Expressions.MethodName)?.getFirstToken(), call.findDirectExpression(Expressions.MethodCallParam));
    }
    if (statement.get() instanceof Statements.Call) {
      // CALL METHOD
      const body = statement.findDirectExpression(Expressions.MethodCallBody);
      check(statement.findDirectExpression(Expressions.MethodSource)?.getLastToken(),
            body?.findDirectExpression(Expressions.MethodCallParam) ?? body);
    }
    return issues;
  }

  private checkConstructorCalls(statement: StatementNode, file: ABAPFile, spaghetti: ISpaghettiScope,
                                operands: OperandTypes): Issue[] {
    const issues: Issue[] = [];
    const check = (name: AbstractToken | undefined, call: ExpressionNode | StatementNode) => {
      const scope = name ? spaghetti.lookupPosition(name.getStart(), file.getFilename()) : undefined;
      if (name === undefined || scope === undefined) {
        return;
      }
      const resolved = resolvedAt(scope, name.getStart(), [ReferenceType.ConstructorReference]);
      // there is no constructor reference for RAISE
      const definition = resolved instanceof ClassDefinition ? resolved
        : statement.get() instanceof Statements.Raise && call === statement ? scope.findClassDefinition(name.getStr()) : undefined;
      const parameters = findConstructor(definition, scope)?.getParameters();
      if (parameters !== undefined) {
        issues.push(...this.checkArguments(call, parameters, file, operands));
      }
    };

    for (const neww of statement.findAllExpressionsRecursive(Expressions.NewObject)) {
      check(neww.findDirectExpression(Expressions.TypeNameOrInfer)?.getFirstToken(), neww);
    }
    if (statement.get() instanceof Statements.CreateObject || statement.get() instanceof Statements.Raise) {
      const name = statement.findDirectExpression(Expressions.ClassName) ?? statement.findDirectExpression(Expressions.Target);
      check(name?.getFirstToken(), statement);
    }
    return issues;
  }

  /** the arguments of a call: a single source, "name = source", or the ones behind EXPORTING */
  private checkArguments(call: ExpressionNode | StatementNode, parameters: IMethodParameters, file: ABAPFile,
                         operands: OperandTypes): Issue[] {
    const issues: Issue[] = [];
    const check = (name: string | undefined, source: ExpressionNode | undefined) => {
      const formal = parameters.getImporting().find(p => p.getName().toUpperCase() === name?.toUpperCase());
      if (formal !== undefined && source !== undefined) {
        issues.push(...this.checkArgument(operands.operand(source), formal, file));
      }
    };

    // the single source of RAISE EXCEPTION is no argument
    if (call instanceof ExpressionNode) {
      check(parameters.getDefaultImporting(), call.findDirectExpression(Expressions.Source));
    }
    const list = (call.findDirectExpression(Expressions.MethodParameters) ?? call).findDirectExpression(Expressions.ParameterListS);
    for (const parameter of list?.findDirectExpressions(Expressions.ParameterS) ?? []) {
      check(parameter.findDirectExpression(Expressions.ParameterName)?.concatTokens(),
            parameter.findDirectExpression(Expressions.Source));
    }
    return issues;
  }

  private checkArgument(actual: IOperand, formal: TypedIdentifier, file: ABAPFile): Issue[] {
    const type = elementaryType(formal.getType());
    if (type === undefined
        || formal.getMeta().includes(IdentifierMeta.GenericLength)
        || this.isConverted(actual, type, this.conf.allowLossless) === false) {
      return [];
    }
    const message = `Implicit conversion from "${this.operandName(actual)}" to "${this.nameOf(type)}", use CONV or EXACT`;
    return [this.operandIssue(file, actual, message, "#")];
  }

  /** a function module does not convert, the types must be the same */
  private checkFunctionCall(statement: StatementNode, file: ABAPFile, operands: OperandTypes): Issue[] {
    const module = statement.get() instanceof Statements.CallFunction ? this.functionModules.findLocalCall(statement) : undefined;
    const exporting = statement.findDirectExpression(Expressions.FunctionParameters)?.findDirectExpression(Expressions.FunctionExporting);
    if (module === undefined || exporting === undefined) {
      return [];
    }

    const issues: Issue[] = [];
    for (const parameter of exporting.findDirectExpressions(Expressions.FunctionExportingParameter)) {
      const source = parameter.findDirectExpression(Expressions.Source);
      const formal = this.functionModules.formalType(parameter, FunctionModuleParameterDirection.importing, module);
      const type = elementaryType(formal?.type);
      if (source === undefined || formal === undefined || type === undefined) {
        continue;
      }
      const actual = operands.operand(source);
      if (this.isConverted(actual, type, false)) {
        const message = `"${this.operandName(actual)}" is not converted to "${this.nameOf(type)}" by the function module, `
          + `use CONV or EXACT`;
        issues.push(this.operandIssue(file, actual, message, formal.name.toLowerCase()));
      }
    }
    return issues;
  }

  private checkComparisons(statement: StatementNode, file: ABAPFile, operands: OperandTypes): Issue[] {
    const issues: Issue[] = [];
    for (const compare of statement.findAllExpressionsRecursive(Expressions.Compare)) {
      const comparison = splitComparison(compare);
      const sources = compare.findDirectExpressions(Expressions.Source);
      if (comparison !== undefined && /^([=<>]+|EQ|NE|LT|LE|GT|GE)$/.test(comparison.operator)) {
        issues.push(...this.checkCompared(operands.operand(comparison.left), [comparison.right], file, operands));
      } else if (sources.length === 3 && compare.findDirectTokenByText("BETWEEN") !== undefined) {
        issues.push(...this.checkCompared(operands.operand(sources[0]), sources.slice(1), file, operands));
      }
    }

    for (const body of statement.findAllExpressionsRecursive(Expressions.SwitchBody)) {
      // SWITCH type( operand WHEN value OR value THEN result ... )
      let operand: IOperand | undefined = undefined;
      let isValue = false;
      const values: ExpressionNode[] = [];
      for (const child of body.getChildren()) {
        if (child instanceof TokenNode) {
          isValue = ["WHEN", "OR"].includes(child.concatTokens().toUpperCase());
        } else if (child.get() instanceof Expressions.Source) {
          if (operand === undefined) {
            operand = operands.operand(child);
          } else if (isValue) {
            values.push(child);
          }
        }
      }
      issues.push(...this.checkCompared(operand, values, file, operands));
    }
    return issues;
  }

  /** compares the values behind WHEN with the operand of the innermost CASE */
  private checkCase(statement: StatementNode, file: ABAPFile, operands: OperandTypes, cases: (IOperand | undefined)[]): Issue[] {
    const get = statement.get();
    if (get instanceof Statements.Case) {
      const source = statement.findDirectExpression(Expressions.Source);
      cases.push(source ? operands.operand(source) : undefined);
    } else if (get instanceof Statements.CaseType) {
      cases.push(undefined);
    } else if (get instanceof Statements.EndCase) {
      cases.pop();
    } else if (get instanceof Statements.When) {
      const values = [
        ...statement.findDirectExpressions(Expressions.Source),
        ...statement.findDirectExpressions(Expressions.Or).flatMap(or => or.findDirectExpressions(Expressions.Source)),
      ];
      return this.checkCompared(cases[cases.length - 1], values, file, operands);
    }
    return [];
  }

  private checkCompared(left: IOperand | undefined, sources: readonly ExpressionNode[], file: ABAPFile,
                        operands: OperandTypes): Issue[] {
    const issues: Issue[] = [];
    for (const right of left === undefined ? [] : sources.map(s => operands.operand(s))) {
      if (this.isMixed(left!, right)) {
        const message = `Comparison of "${this.operandName(left!)}" with "${this.operandName(right)}", use CONV or EXACT`;
        issues.push(this.operandIssue(file, right, message));
      }
    }
    return issues;
  }

  private checkCalculations(statement: StatementNode, file: ABAPFile, operands: OperandTypes): Issue[] {
    const issues: Issue[] = [];
    const parts = new Set<ExpressionNode>();
    // the outer sources come first, one issue for each calculation
    for (const source of statement.findAllExpressionsRecursive(Expressions.Source)) {
      const calculation = parts.has(source) ? undefined : operands.calculation(source, parts);
      issues.push(...this.checkCalculated(calculation?.operands ?? [], calculation?.invalidDate, file));
    }

    // "a += b" calculates with a and b
    const target = statement.get() instanceof Statements.Move ? statement.findDirectExpression(Expressions.Target) : undefined;
    const source = statement.findDirectExpression(Expressions.Source);
    const operator = statement.getChildren().slice(1, -2).map(c => c.concatTokens()).join(" ");
    if (target !== undefined && source !== undefined && /^([+-] ?|[*/])=$/.test(operator)) {
      const type = elementaryType(operands.typeOfChain(target.getChildren()));
      const first: IOperand = {
        start: target.getFirstToken().getStart(),
        end: target.getLastToken().getEnd(),
        type,
        literal: undefined,
        isString: false,
        packedResult: false,
        date: dateOrTime(type),
      };
      const second = operands.operand(source);
      const invalidDate: [IOperand, IOperand] | undefined = operands.isInvalidDate(first, operator[0], second)
        ? [first, second] : undefined;
      issues.push(...this.checkCalculated([first, second], invalidDate, file));
    }
    return issues;
  }

  private checkCalculated(operands: readonly IOperand[], invalidDate: [IOperand, IOperand] | undefined, file: ABAPFile): Issue[] {
    let found = invalidDate;
    for (let i = 1; i < operands.length && found === undefined; i++) {
      const other = operands.slice(0, i).find(o => this.isMixedCalculation(o, operands[i]));
      found = other ? [other, operands[i]] : undefined;
    }
    if (found === undefined) {
      return [];
    }
    const message = `Calculation with "${this.operandName(found[0])}" and "${this.operandName(found[1])}", use CONV or EXACT`;
    return [this.operandIssue(file, found[1], message)];
  }

  /** a date or time is a number of type i in a calculation, only a number of that type is added to it */
  private isMixedCalculation(first: IOperand, second: IOperand): boolean {
    const isText = (o: IOperand) => o.literal !== undefined && o.literal.integer !== true;
    if ((first.date && isText(second)) || (second.date && isText(first))) {
      return true;
    }
    return this.isMixed(asNumber(first), asNumber(second));
  }

  /** "date + 1" is a number, but it is meant as a date where it is compared with one: "date + 1 > + other" */
  private isSameDate(date: AbstractType | undefined, type: AbstractType | undefined): boolean {
    return date !== undefined && type !== undefined && identicalTypes(date, type);
  }

  /** the two operands have different types, and none is a literal that fits the other one */
  private isMixed(first: IOperand, second: IOperand): boolean {
    if (first.literal !== undefined) {
      return second.literal === undefined && this.isMixed(second, first);
    } else if (first.type === undefined || this.isSameDate(first.date, second.date)) {
      return false;
    } else if (first.packedResult === true) {
      // the number of decimals is not known
      return second.literal !== undefined
        ? this.isConverted(second, new DecFloat34Type(), false)
        : second.type !== undefined && !(second.type instanceof PackedType)
          && !(this.conf.allowLossless && isLossless(second.type, first.type));
    }
    return this.isConverted(second, first.type, false)
      && !(this.conf.allowLossless && second.literal === undefined
        && (isLossless(second.type!, first.type) || isLossless(first.type, second.type!)));
  }

  private isConverted(actual: IOperand, type: AbstractType, allowLossless: boolean): boolean {
    if (actual.literal !== undefined) {
      return literalFits(actual.literal, actual.isString, type) === false;
    }
    return actual.type !== undefined
      && !(actual.packedResult && type instanceof PackedType)
      && identicalTypes(actual.type, type) === false
      && (allowLossless !== true || isLossless(actual.type, type) === false);
  }

  private nameOf(type: AbstractType): string {
    return type.toText(0).replace(/`/g, "");
  }

  private operandName(operand: IOperand): string {
    return operand.packedResult ? "p" : this.nameOf(operand.type!);
  }

  /** with a type for CONV there is a quick fix */
  private operandIssue(file: ABAPFile, operand: IOperand, message: string, type?: string): Issue {
    const fix = type === undefined ? undefined : EditHelper.merge(
      EditHelper.insertAt(file, operand.end, " )"),
      EditHelper.insertAt(file, operand.start, `CONV ${type}( `));
    return Issue.atRange(file, operand.start, operand.end, message, this.getMetadata().key, this.conf.severity, fix);
  }

  private buildIssue(file: ABAPFile, node: ExpressionNode, source: AbstractType, target: AbstractType, fixable: boolean): Issue {
    const message = `Implicit conversion from "${this.nameOf(source)}" to "${this.nameOf(target)}", use CONV or EXACT`;
    const start = node.getFirstToken().getStart();
    const end = node.getLastToken().getEnd();
    const fix = fixable ? EditHelper.replaceRange(file, start, end, "CONV #( " + node.concatTokens() + " )") : undefined;
    return Issue.atRange(file, start, end, message, this.getMetadata().key, this.conf.severity, fix);
  }

}
