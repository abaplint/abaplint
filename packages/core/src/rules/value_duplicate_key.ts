import * as Expressions from "../abap/2_statements/expressions";
import {ABAPFile} from "../abap/abap_file";
import {ISpaghettiScope} from "../abap/5_syntax/_spaghetti_scope";
import {SyntaxLogic} from "../abap/5_syntax/syntax";
import {ExpressionNode} from "../abap/nodes";
import {StructureType, TableType} from "../abap/types/basic";
import {Issue} from "../issue";
import {ABAPObject} from "../objects/_abap_object";
import {IObject} from "../objects/_iobject";
import {IRegistry} from "../_iregistry";
import {BasicRuleConfig} from "./_basic_rule_config";
import {IRule, IRuleMetadata} from "./_irule";
import {constructorType, literalValue} from "./_literal";

/** the components given in a row, or in front of the rows, in upper case */
type Assignments = Map<string, ExpressionNode>;

export class ValueDuplicateKeyConf extends BasicRuleConfig {
}

export class ValueDuplicateKey implements IRule {
  private reg: IRegistry;
  private conf = new ValueDuplicateKeyConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "value_duplicate_key",
      title: "Duplicate key in VALUE",
      shortDescription: `Reports rows of a VALUE expression with the same values for the unique primary key of the table`,
      extendedInformation: `Two rows with the same unique primary key raise the exception CX_SY_ITAB_DUPLICATE_KEY at runtime.

Only literals are compared. A key component that is not given is initial, also components given in front
of the rows are taken into account.

Not reported: rows where a key component is not a literal, rows from LINES OF, VALUE with FOR,
secondary keys, and tables without a unique primary key.
Objects with syntax errors are skipped.`,
      tags: [],
      badExample: `TYPES: BEGIN OF ty_row,
         id   TYPE i,
         text TYPE string,
       END OF ty_row.
DATA lt_rows TYPE HASHED TABLE OF ty_row WITH UNIQUE KEY id.
lt_rows = VALUE #( ( id = 1 text = \`first\` )
                   ( id = 1 text = \`second\` ) ).`,
      goodExample: `TYPES: BEGIN OF ty_row,
         id   TYPE i,
         text TYPE string,
       END OF ty_row.
DATA lt_rows TYPE HASHED TABLE OF ty_row WITH UNIQUE KEY id.
lt_rows = VALUE #( ( id = 1 text = \`first\` )
                   ( id = 2 text = \`second\` ) ).`,
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: ValueDuplicateKeyConf) {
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

    let spaghetti: ISpaghettiScope | undefined = undefined;
    const issues: Issue[] = [];
    for (const file of obj.getABAPFiles()) {
      for (const source of file.getStructure()?.findAllExpressionsRecursive(Expressions.Source) || []) {
        const typeNode = source.findDirectExpression(Expressions.TypeNameOrInfer);
        const body = source.findDirectExpression(Expressions.ValueBody);
        if (typeNode === undefined
            || body === undefined
            || body.findDirectExpressions(Expressions.ValueBodyLine).length < 2
            || body.findDirectExpression(Expressions.For) !== undefined) {
          continue;
        }

        if (spaghetti === undefined) {
          const syntax = new SyntaxLogic(this.reg, obj).run();
          if (syntax.issues.length > 0) {
            return [];
          }
          spaghetti = syntax.spaghetti;
        }

        const type = constructorType(file, typeNode, spaghetti);
        if (type instanceof TableType) {
          issues.push(...this.checkRows(file, body, type));
        }
      }
    }
    return issues;
  }

////////////////

  private checkRows(file: ABAPFile, body: ExpressionNode, type: TableType): Issue[] {
    const components = this.keyComponents(type);
    if (components.length === 0) {
      return [];
    }

    const issues: Issue[] = [];
    const header: Assignments = new Map();
    const found = new Map<string, ExpressionNode>();
    for (const child of body.getChildren()) {
      if (!(child instanceof ExpressionNode)) {
        continue;
      } else if (child.get() instanceof Expressions.FieldAssignment) {
        this.addAssignment(header, child);
      } else if (child.get() instanceof Expressions.ValueBodyLine) {
        const key = this.rowKey(child, header, components, type);
        if (key === undefined) {
          continue;
        }
        const previous = found.get(key);
        if (previous === undefined) {
          found.set(key, child);
          continue;
        }
        const message = `Duplicate key, same values as in the row in line ${previous.getFirstToken().getRow()}`
          + `, raises CX_SY_ITAB_DUPLICATE_KEY`;
        issues.push(Issue.atToken(file, child.getFirstToken(), message, this.getMetadata().key, this.conf.severity));
      }
    }
    return issues;
  }

  /** the components of the unique primary key in upper case, empty if there is no unique key or it is not known */
  private keyComponents(type: TableType): string[] {
    const key = type.getOptions().primaryKey;
    if (key === undefined || key.isUnique === false) {
      return [];
    }
    const names = key.keyFields.map(f => f.toUpperCase());
    const row = type.getRowType();
    if (names.length === 1 && names[0] === "TABLE_LINE" && row instanceof StructureType) {
      return row.getComponents().filter(c => c.asInclude !== true).map(c => c.name.toUpperCase());
    }
    return names;
  }

  /** the values of the key, undefined if one of them is not known */
  private rowKey(line: ExpressionNode, header: Assignments, components: string[], type: TableType): string | undefined {
    if (line.findDirectExpression(Expressions.ValueBodyLines) !== undefined) {
      return undefined;
    }

    const source = line.findDirectExpression(Expressions.Source);
    if (source !== undefined) {
      return components.length === 1 && components[0] === "TABLE_LINE" ? this.value(source) : undefined;
    }

    const rowType = type.getRowType();
    if (!(rowType instanceof StructureType)) {
      return undefined;
    }

    const row: Assignments = new Map(header);
    for (const assignment of line.findDirectExpressions(Expressions.FieldAssignment)) {
      this.addAssignment(row, assignment);
    }
    // parts of a substructure, and the group name of an include, can set a key component as well
    const plain = rowType.getComponents().filter(c => c.asInclude !== true).map(c => c.name.toUpperCase());
    if ([...row.keys()].some(name => plain.includes(name) === false)
        || components.some(name => plain.includes(name) === false)) {
      return undefined;
    }

    const values: string[] = [];
    for (const name of components) {
      const given = row.get(name);
      const value = given === undefined ? "initial" : this.value(given);
      if (value === undefined) {
        return undefined;
      }
      values.push(value);
    }
    return JSON.stringify(values);
  }

  /** the value of a literal, undefined for anything else */
  private value(source: ExpressionNode): string | undefined {
    const literal = literalValue(source);
    if (literal === undefined) {
      return undefined;
    } else if (literal.integer === true) {
      return "integer " + literal.value;
    }
    // trailing blanks of a text field literal are not significant
    const isTextField = source.getFirstToken().getStr().startsWith("'");
    return "text " + (isTextField ? literal.value.trimEnd() : literal.value);
  }

  private addAssignment(row: Assignments, assignment: ExpressionNode) {
    const name = assignment.findDirectExpression(Expressions.FieldSub)?.concatTokens().toUpperCase();
    const source = assignment.findDirectExpression(Expressions.Source);
    if (name !== undefined && source !== undefined) {
      row.set(name, source);
    }
  }

}
