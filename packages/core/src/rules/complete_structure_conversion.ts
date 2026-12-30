import {Issue} from "../issue";
import {BasicRuleConfig} from "./_basic_rule_config";
import {IRule, IRuleMetadata} from "./_irule";
import {IObject} from "../objects/_iobject";
import {IRegistry} from "../_iregistry";
import {ABAPObject} from "../objects/_abap_object";
import {ABAPFile} from "../abap/abap_file";
import * as Expressions from "../abap/2_statements/expressions";
import * as Statements from "../abap/2_statements/statements";
import {ExpressionNode, StatementNode, TokenNode} from "../abap/nodes";
import {SyntaxLogic} from "../abap/5_syntax/syntax";
import {ISpaghettiScope} from "../abap/5_syntax/_spaghetti_scope";
import {ReferenceType} from "../abap/5_syntax/_reference";
import {parseMapping} from "../abap/5_syntax/_corresponding_mapping";
import {columns} from "../abap/5_syntax/_character_start";
import {Select} from "../abap/5_syntax/expressions/select";
import {FunctionModuleParameterDirection, MethodDefinition} from "../abap/types";
import {IdentifierMeta} from "../abap/types/_typed_identifier";
import {AbstractType} from "../abap/types/basic/_abstract_type";
import {StructureType, TableType, UnknownType} from "../abap/types/basic";
import {DDIC} from "../ddic";
import {VirtualPosition} from "../virtual_position";
import {methodReferences, typedIdentifierAt} from "./_type_lookup";
import {actualParameters} from "./_actual_parameters";
import {OperandTypes} from "./_operand_type";
import {FunctionModuleIndex} from "./_function_modules";
import {splitComparison} from "./_compare";
import {componentPaths, convertedStructures, notFilled, sameShape, withoutNames} from "./_structure_conversion";

export class CompleteStructureConversionConf extends BasicRuleConfig {
  /** Report structures that are assigned, compared or passed by position, and do not have the same component names and types
   * in the same order */
  public byPosition: boolean = false;
  /** Report CORRESPONDING, MOVE-CORRESPONDING and INTO CORRESPONDING FIELDS OF if a component of the target gets no value */
  public byName: boolean = false;
  /** With byPosition, also report assignments between two different types with the same components */
  public differentTypes: boolean = false;
  /** Report VALUE if it does not name all components of the structure and has no BASE, "VALUE #( )" is allowed */
  public completeValues: boolean = false;
  /** With byName, allow an incomplete CORRESPONDING with MAPPING FROM ENTITY, MAPPING TO ENTITY or a control structure */
  public allowEntityMapping: boolean = false;
}

/** the components that get no value, and the expression that should give them one */
type Missing = {names: string[], node: ExpressionNode};

interface IContext {
  file: ABAPFile;
  spaghetti: ISpaghettiScope;
  operands: OperandTypes;
  methods: Map<string, MethodDefinition>;
  /** the types of the expressions behind BASE, which have no inferred type of their own for "#" */
  baseTypes: Map<ExpressionNode, AbstractType>;
}

export class CompleteStructureConversion implements IRule {
  private reg: IRegistry;
  private functionModules: FunctionModuleIndex;
  private conf = new CompleteStructureConversionConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "complete_structure_conversion",
      title: "Complete structure conversion",
      shortDescription: `Every component of a structure gets a value, and by its name, where another structure is converted to it`,
      extendedInformation: `Structures with other components are converted by position: neighbouring components can change places, texts
move from one component into the next, and the rest is cut off or initial. CORRESPONDING goes by name, but leaves the components
initial that only the target has, also after a component is renamed. Nothing of this shows in the source.

All options are off by default, so the rule reports nothing until one of them is switched on.

byPosition: checked are assignments, components and rows in VALUE, BASE, comparisons, and the parameters of methods, constructors
and function modules in the registry. The two structures, also substructures and the rows of tables, must have the same component
names and types in the same order. A structure and an elementary field are reported too. Not checked: statements for internal
and database tables like APPEND and INSERT, CASE, and PERFORM.

byName: each component of the target must have one of the same name and type in the source, or one that MAPPING assigns to it. The
order does not matter, and the source can have more components. Otherwise CORRESPONDING must be the BASE of a VALUE that names the
rest, or have a BASE itself. The BASE of an internal table does not count, it gives the new rows no values. The rows of a table in
a component are assigned by position, unless DEEP, MAPPING, EXCEPT or EXPANDING NESTED TABLES is used. Not checked:
CORRESPONDING with a lookup table, and field lists of SELECT which are not known statically.

completeValues: write "VALUE #( BASE VALUE #( ) id = 1 )" if the other components are initial on purpose. A component that is added
to the type later is reported wherever a structure is built without it. The rows of internal tables are checked too.

Never reported: generic, void and unknown types.

https://help.sap.com/doc/abapdocu_latest_index_htm/latest/en-US/abenconversion_flat_flat.htm
https://help.sap.com/doc/abapdocu_latest_index_htm/latest/en-US/abencompatibility.htm`,
      tags: [],
      badExample: `TYPES: BEGIN OF t_order,
         id    TYPE i,
         price TYPE i,
       END OF t_order.
TYPES: BEGIN OF t_line,
         price    TYPE i,
         id       TYPE i,
         position TYPE i,
       END OF t_line.
DATA l_order TYPE t_order.
DATA l_line TYPE t_line.
l_line = l_order.
l_line = CORRESPONDING #( l_order ).`,
      goodExample: `TYPES: BEGIN OF t_order,
         id    TYPE i,
         price TYPE i,
       END OF t_order.
TYPES: BEGIN OF t_line,
         price    TYPE i,
         id       TYPE i,
         position TYPE i,
       END OF t_line.
DATA l_order TYPE t_order.
DATA l_line TYPE t_line.
l_line = VALUE #( BASE CORRESPONDING #( l_order ) position = 1 ).
l_order = CORRESPONDING #( l_line ).`,
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: CompleteStructureConversionConf) {
    this.conf = conf;
  }

  public initialize(reg: IRegistry) {
    this.reg = reg;
    this.functionModules = new FunctionModuleIndex(reg);
    return this;
  }

  public run(obj: IObject): readonly Issue[] {
    if (!(obj instanceof ABAPObject)
        || (!this.conf.byPosition && !this.conf.byName && !this.conf.completeValues)) {
      return [];
    }

    const syntax = new SyntaxLogic(this.reg, obj).run();
    if (syntax.issues.length > 0) {
      return [];
    }

    const issues: Issue[] = [];
    for (const file of obj.getABAPFiles()) {
      const context: IContext = {
        file,
        spaghetti: syntax.spaghetti,
        operands: new OperandTypes(file, syntax.spaghetti),
        methods: methodReferences(syntax.spaghetti.getTop(), file.getFilename()),
        baseTypes: new Map<ExpressionNode, AbstractType>(),
      };
      for (const statement of file.getStatements()) {
        if (statement.getFirstToken().getStart() instanceof VirtualPosition) {
          continue; // code in macros
        }
        if (this.conf.byPosition) {
          issues.push(...this.checkAssignment(statement, context));
          issues.push(...this.checkConstructors(statement, context));
          issues.push(...this.checkComparisons(statement, context));
          issues.push(...this.checkParameters(statement, context));
          issues.push(...this.checkFunctionCall(statement, context));
        }
        if (this.conf.byName) {
          issues.push(...this.checkMoveCorresponding(statement, context));
          issues.push(...this.checkSelects(statement, context));
        }
        if (this.conf.byName || this.conf.completeValues) {
          issues.push(...this.checkMissing(statement, context));
        }
      }
    }
    return issues;
  }

////////////////////////////////////////
// by position

  private checkAssignment(statement: StatementNode, context: IContext): Issue[] {
    const targets = statement.findDirectExpressions(Expressions.Target);
    const source = statement.findDirectExpression(Expressions.Source);
    // not the calculation assignments and the casts
    const keywords = statement.getChildren()
      .filter(c => c instanceof TokenNode).map(c => c.concatTokens().toUpperCase()).filter(t => t !== ".").join(" ");
    if (!(statement.get() instanceof Statements.Move)
        || targets.length === 0
        || source === undefined
        || /^(=( =)*|MOVE (EXACT )?TO)$/.test(keywords) === false) {
      return [];
    }

    // "a = b = c" assigns c to b, and then b to a
    const nodes = [...targets, source];
    const types = nodes.map(n => this.typeOf(n, context));
    const issues: Issue[] = [];
    for (let i = nodes.length - 1; i > 0; i--) {
      issues.push(...this.checkAssigned(nodes[i], types[i], types[i - 1], context));
    }
    return issues;
  }

  /** BASE, and the components and rows of VALUE */
  private checkConstructors(statement: StatementNode, context: IContext): Issue[] {
    const issues: Issue[] = [];
    const check = (source: ExpressionNode | undefined, target: AbstractType | undefined) => {
      if (source !== undefined) {
        issues.push(...this.checkAssigned(source, this.typeOf(source, context), target, context));
      }
    };

    for (const node of statement.findAllExpressionsRecursive(Expressions.Source)) {
      const type = this.constructedType(node, context);
      const value = node.findDirectExpression(Expressions.ValueBody);
      const corresponding = node.findDirectExpression(Expressions.CorrespondingBody);
      check(corresponding?.findDirectExpression(Expressions.CorrespondingBodyBase)?.findDirectExpression(Expressions.Source), type);
      if (value === undefined || type === undefined) {
        continue;
      }
      check(value.findDirectExpression(Expressions.ValueBase)?.findDirectExpression(Expressions.Source), type);

      const row = type instanceof TableType ? type.getRowType() : type;
      const lines = value.findDirectExpressions(Expressions.ValueBodyLine);
      for (const line of lines) {
        check(line.findDirectExpression(Expressions.Source), row);
        check(line.findDirectExpression(Expressions.ValueBodyLines)?.findDirectExpression(Expressions.Source), type);
      }
      for (const assignment of [value, ...lines].flatMap(n => n.findDirectExpressions(Expressions.FieldAssignment))) {
        let component: AbstractType | undefined = row;
        for (const name of this.fieldName(assignment).split("-")) {
          component = component instanceof StructureType ? component.getComponentByName(name) : undefined;
        }
        check(assignment.findDirectExpression(Expressions.Source), component);
      }
    }
    return issues;
  }

  private checkComparisons(statement: StatementNode, context: IContext): Issue[] {
    const issues: Issue[] = [];
    for (const compare of statement.findAllExpressionsRecursive(Expressions.Compare)) {
      const comparison = splitComparison(compare);
      if (comparison !== undefined && /^([=<>]+|EQ|NE|LT|LE|GT|GE)$/.test(comparison.operator)) {
        const found = this.byPosition(this.typeOf(comparison.left, context), this.typeOf(comparison.right, context), false);
        if (found !== undefined) {
          issues.push(this.issue(context, compare, `${found.from} is compared with ${found.to} by position, compare the components`));
        }
      }
    }
    return issues;
  }

  private checkParameters(statement: StatementNode, context: IContext): Issue[] {
    return actualParameters(statement, context.file, context.methods, context.spaghetti)
      .filter(p => p.formal.getMeta().includes(IdentifierMeta.GenericLength) === false)
      .flatMap(p => this.checkParameter(p.actual, p.formal.getType(), context));
  }

  private checkFunctionCall(statement: StatementNode, context: IContext): Issue[] {
    const module = statement.get() instanceof Statements.CallFunction ? this.functionModules.findLocalCall(statement) : undefined;
    const parameters = statement.findDirectExpression(Expressions.FunctionParameters);
    if (module === undefined || parameters === undefined) {
      return [];
    }

    const issues: Issue[] = [];
    const check = (parameter: ExpressionNode, direction: FunctionModuleParameterDirection, actual: ExpressionNode | undefined) => {
      const formal = this.functionModules.formalType(parameter, direction, module);
      if (actual !== undefined && formal !== undefined) {
        issues.push(...this.checkParameter(actual, formal.type, context));
      }
    };
    const exporting = parameters.findDirectExpression(Expressions.FunctionExporting);
    for (const p of exporting?.findDirectExpressions(Expressions.FunctionExportingParameter) ?? []) {
      check(p, FunctionModuleParameterDirection.importing, p.findDirectExpression(Expressions.Source));
    }
    for (const [keyword, direction] of [
      ["IMPORTING", FunctionModuleParameterDirection.exporting],
      ["CHANGING", FunctionModuleParameterDirection.changing]] as const) {
      for (const p of parameters.findExpressionAfterToken(keyword)?.findDirectExpressions(Expressions.ParameterT) ?? []) {
        check(p, direction, p.findDirectExpression(Expressions.Target));
      }
    }
    return issues;
  }

  private checkParameter(actual: ExpressionNode, formal: AbstractType, context: IContext): Issue[] {
    const found = this.byPosition(this.typeOf(actual, context), formal, false);
    return found === undefined ? []
      : [this.issue(context, actual, `${found.from} is passed for ${found.to} by position, use CORRESPONDING or VALUE`)];
  }

  private checkAssigned(node: ExpressionNode, source: AbstractType | undefined, target: AbstractType | undefined,
                        context: IContext): Issue[] {
    const found = this.byPosition(source, target, this.conf.differentTypes);
    return found === undefined ? []
      : [this.issue(context, node, `${found.from} is assigned to ${found.to} by position, use CORRESPONDING or VALUE`)];
  }

  /** the names of the types if they are converted by position */
  private byPosition(from: AbstractType | undefined, to: AbstractType | undefined,
                     differentTypes: boolean): {from: string, to: string} | undefined {
    const structures = convertedStructures(from, to);
    if (structures === undefined) {
      return undefined;
    }
    const {first, second} = structures;
    const same = sameShape(first, second);
    const [firstName, secondName] = [this.typeName(first), this.typeName(second)];
    const isDifferent = differentTypes && same === true
      && firstName !== undefined && secondName !== undefined && firstName !== secondName;
    return same === false || isDifferent ? {from: this.describe(first), to: this.describe(second)} : undefined;
  }

  private typeName(type: AbstractType): string | undefined {
    return (type.getQualifiedName() ?? type.getDDICName())?.toUpperCase();
  }

  private describe(type: AbstractType): string {
    if (type instanceof StructureType) {
      const name = this.typeName(type);
      return name ? `structure "${name.toLowerCase()}"` : "a structure";
    }
    return `"${type.toText(0).replace(/`/g, "")}"`;
  }

////////////////////////////////////////
// by name

  /** CORRESPONDING and VALUE, one that is the BASE of another one only together with it */
  private checkMissing(statement: StatementNode, context: IContext): Issue[] {
    const issues: Issue[] = [];
    const bases = new Set<ExpressionNode>();
    // the outer sources come first
    for (const source of statement.findAllExpressionsRecursive(Expressions.Source)) {
      const missing = bases.has(source) ? undefined : this.missing(source, bases, context);
      if (missing !== undefined && missing.names.length > 0) {
        issues.push(this.missingIssue(context, missing.node, missing.names));
      }
      if (this.conf.completeValues) {
        issues.push(...this.checkRows(source, context));
      }
    }
    return issues;
  }

  private missing(source: ExpressionNode, bases: Set<ExpressionNode>, context: IContext): Missing | undefined {
    const value = source.findDirectExpression(Expressions.ValueBody);
    const corresponding = source.findDirectExpression(Expressions.CorrespondingBody);
    const type = this.constructedType(source, context);
    if (corresponding !== undefined) {
      const names = this.conf.byName ? this.missingInCorresponding(corresponding, type, context) : [];
      const base = corresponding.findDirectExpression(Expressions.CorrespondingBodyBase)?.findDirectExpression(Expressions.Source);
      if (base === undefined || !(type instanceof StructureType)) {
        return {names, node: source};
      }
      bases.add(base);
      const inBase = this.missing(base, bases, context)?.names ?? [];
      return {names: names.filter(n => inBase.includes(n)), node: source};
    } else if (value === undefined || !(type instanceof StructureType)) {
      return undefined;
    }

    const assigned = value.findDirectExpressions(Expressions.FieldAssignment).map(f => this.fieldName(f));
    const base = value.findDirectExpression(Expressions.ValueBase)?.findDirectExpression(Expressions.Source);
    if (base !== undefined) {
      bases.add(base);
      const missing = this.missing(base, bases, context);
      return missing ? {names: withoutNames(missing.names, assigned), node: missing.node} : undefined;
    } else if (this.conf.completeValues === false || assigned.length === 0) {
      return undefined;
    }
    return {names: withoutNames(componentPaths(type), assigned), node: source};
  }

  /** the rows of an internal table in VALUE */
  private checkRows(source: ExpressionNode, context: IContext): Issue[] {
    const value = source.findDirectExpression(Expressions.ValueBody);
    const type = value ? this.constructedType(source, context) : undefined;
    const row = type instanceof TableType ? type.getRowType() : undefined;
    if (value === undefined || !(row instanceof StructureType)) {
      return [];
    }

    const issues: Issue[] = [];
    // "VALUE #( a = 1 ( b = 2 ) ( b = 3 ) )", a has the same value in all rows behind it
    const common: string[] = [];
    for (const child of value.getChildren()) {
      if (!(child instanceof ExpressionNode)) {
        continue;
      } else if (child.get() instanceof Expressions.FieldAssignment) {
        common.push(this.fieldName(child));
      } else if (child.get() instanceof Expressions.ValueBodyLine) {
        const assigned = child.findDirectExpressions(Expressions.FieldAssignment).map(f => this.fieldName(f));
        const names = assigned.length === 0 ? [] : withoutNames(componentPaths(row), [...common, ...assigned]);
        if (names.length > 0) {
          issues.push(this.missingIssue(context, child, names));
        }
      }
    }
    return issues;
  }

  private missingInCorresponding(body: ExpressionNode, target: AbstractType | undefined, context: IContext): string[] {
    const sources = body.findDirectExpressions(Expressions.Source);
    const isEntity = body.findDirectTokenByText("ENTITY") !== undefined || body.findDirectTokenByText("CONTROL") !== undefined;
    if (sources.length !== 1 || (isEntity && this.conf.allowEntityMapping)) {
      return [];
    }
    return this.missingNames(target, this.typeOf(sources[0], context), body.findDirectTokenByText("DEEP") !== undefined, body);
  }

  private missingNames(target: AbstractType | undefined, source: AbstractType | undefined, deep: boolean,
                       body?: ExpressionNode): string[] {
    if (target instanceof TableType && source instanceof TableType) {
      if (target.isWithHeader() || source.isWithHeader()) {
        return [];
      }
      [target, source] = [target.getRowType(), source.getRowType()];
    }
    return target instanceof StructureType && source instanceof StructureType
      ? notFilled(target, source, deep, body ? parseMapping(body.getChildren()) : undefined) : [];
  }

  private checkMoveCorresponding(statement: StatementNode, context: IContext): Issue[] {
    const source = statement.findDirectExpression(Expressions.Source);
    const target = statement.findDirectExpression(Expressions.SimpleTarget);
    if (!(statement.get() instanceof Statements.MoveCorresponding) || source === undefined || target === undefined) {
      return [];
    }
    const deep = statement.concatTokens().toUpperCase().includes(" EXPANDING NESTED TABLES");
    const names = this.missingNames(this.typeOf(target, context), this.typeOf(source, context), deep);
    return names.length === 0 ? [] : [this.missingIssue(context, target, names)];
  }

  private checkSelects(statement: StatementNode, context: IContext): Issue[] {
    const issues: Issue[] = [];
    for (const select of statement.findAllExpressionsRecursive(Expressions.Select)) {
      const into = select.findDirectExpression(Expressions.SQLIntoStructure) ?? select.findDirectExpression(Expressions.SQLIntoTable);
      const target = into?.findDirectExpression(Expressions.SQLTarget)?.findDirectExpression(Expressions.Target);
      if (into?.findDirectTokenByText("CORRESPONDING") === undefined || target === undefined) {
        continue;
      }
      let type = this.typeOf(target, context);
      if (type instanceof TableType && into.get() instanceof Expressions.SQLIntoTable) {
        type = type.getRowType();
      }
      const selected = type instanceof StructureType ? this.selectedColumns(select) : undefined;
      if (selected === undefined || !(type instanceof StructureType)) {
        continue;
      }
      const names = columns(type).filter(c => {
        const column = selected.get(c.name.toUpperCase());
        return column === undefined || sameShape(column, c.type) === false;
      }).map(c => c.name);
      if (names.length > 0) {
        issues.push(this.missingIssue(context, target, names));
      }
    }
    return issues;
  }

  /** the names and types of the columns, undefined if they are not known */
  private selectedColumns(select: ExpressionNode): Map<string, AbstractType> | undefined {
    const from = select.findDirectExpression(Expressions.SQLFrom);
    const fields = Select.findFields(select);
    if (from === undefined || fields.length === 0
        || fields.some(f => f.expression.findFirstExpression(Expressions.Dynamic) !== undefined)) {
      return undefined;
    }

    const ddic = new DDIC(this.reg);
    const tables = from.findAllExpressions(Expressions.SQLFromSource).map(s => {
      const name = s.findDirectExpression(Expressions.DatabaseTable)?.concatTokens();
      return {
        name: (s.findDirectExpression(Expressions.SQLAsName)?.concatTokens() ?? name)?.toUpperCase(),
        type: name ? ddic.lookupTableOrView(name).type : undefined,
      };
    });
    const unknown = new UnknownType("column");
    const ret = new Map<string, AbstractType>();
    for (const field of fields) {
      const code = field.code.toUpperCase();
      const simple = code.match(/^(?:([\w/]+)~)?([\w/]+)$/);
      if (simple !== null) {
        const found = tables.filter(t => simple[1] === undefined ? tables.length === 1 : t.name === simple[1])[0]?.type;
        const type = found instanceof StructureType ? found.getComponentByName(simple[2]) : undefined;
        ret.set((field.as || simple[2]).toUpperCase(), type ?? unknown);
      } else if (field.as !== "") {
        ret.set(field.as.toUpperCase(), unknown);
      } else if (code === "*") {
        for (const table of tables) {
          if (!(table.type instanceof StructureType)) {
            return undefined;
          }
          columns(table.type).forEach(c => ret.set(c.name.toUpperCase(), c.type));
        }
      } else if (/[~\\]/.test(code) && code.includes("(") === false) {
        // "a~*", or a path expression, which has a name of its own
        return undefined;
      }
    }
    return ret;
  }

////////////////////////////////////////

  /** the type of a Source or a target */
  private typeOf(node: ExpressionNode, context: IContext): AbstractType | undefined {
    return node.get() instanceof Expressions.Source
      ? context.operands.typeOf(node)
      : context.operands.typeOfChain(node.getChildren());
  }

  /** the type behind VALUE, CORRESPONDING etc., also for "#". Call it for the outer expressions first */
  private constructedType(source: ExpressionNode, context: IContext): AbstractType | undefined {
    const start = source.findDirectExpression(Expressions.TypeNameOrInfer)?.getFirstToken().getStart();
    if (start === undefined) {
      return undefined;
    }
    const scope = context.spaghetti.lookupPosition(start, context.file.getFilename());
    const type = typedIdentifierAt(scope, start, [ReferenceType.InferredType])?.getType() ?? context.baseTypes.get(source);
    const base = source.findDirectExpression(Expressions.ValueBody)
      ?.findDirectExpression(Expressions.ValueBase)?.findDirectExpression(Expressions.Source);
    if (type !== undefined && base !== undefined) {
      context.baseTypes.set(base, type);
    }
    return type;
  }

  private fieldName(assignment: ExpressionNode): string {
    return assignment.findDirectExpression(Expressions.FieldSub)?.concatTokens() ?? "";
  }

  private missingIssue(context: IContext, node: ExpressionNode, names: readonly string[]): Issue {
    const shown = names.slice(0, 5).map(n => `"${n.toLowerCase()}"`).join(", ");
    const more = names.length > 5 ? ` and ${names.length - 5} more` : "";
    return this.issue(context, node, `No value by its name for ${shown}${more}`);
  }

  private issue(context: IContext, node: ExpressionNode, message: string): Issue {
    return Issue.atRange(context.file, node.getFirstToken().getStart(), node.getLastToken().getEnd(), message,
                         this.getMetadata().key, this.conf.severity);
  }

}
