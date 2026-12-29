import * as Expressions from "../2_statements/expressions";
import {ExpressionNode, StatementNode} from "../nodes";
import {AbstractType} from "../types/basic/_abstract_type";
import {ITableKey, StringType, StructureType, TableAccessType, TableType, UnknownType, VoidType, XStringType} from "../types/basic";
import {Release, releaseAtLeast} from "../../version";
import {SyntaxInput, syntaxIssue} from "./_syntax_input";
import {isOptimizableForSortedKey} from "./_key_compare";

/** Checks the static WHERE condition of a statement with USING KEY, returns the error message.
 *  https://github.com/abap2xlsx/abap2xlsx/issues/1341 */
export function checkSecondaryKeyWhere(node: StatementNode, cond: ExpressionNode, tableType: TableType,
                                       statement: string, input: SyntaxInput): string | undefined {
  const keyName = node.findExpressionAfterToken("KEY");
  // it might be dynamic, in that case we cannot check anything; and
  // primary_key is the predefined name of the primary key every table has, it might also have an alias
  if (keyName === undefined || keyName.get() instanceof Expressions.Dynamic) {
    return undefined;
  }
  const name = keyName.getFirstToken().getStr().toUpperCase();
  if (name === "PRIMARY_KEY" || name === tableType.getOptions().primaryKey?.alias?.toUpperCase()) {
    return undefined;
  }

  // the predefined name of the key used by the innermost LOOP, that key is not known here
  if (name === "LOOP_KEY") {
    return input.inLoop === true ? undefined : statement + ", USING KEY loop_key is only possible inside a LOOP";
  }

  const key: ITableKey | undefined = tableType.findSecondaryKey(name);
  if (key === undefined) {
    return "Key " + keyName.concatTokens() + " not found in table type";
  }

  for (const operator of ["OR", "EQUIV"]) {
    if (cond.findDirectTokenByText(operator) !== undefined) {
      return statement + `, secondary key requires an optimizable WHERE, top-level ${operator} not allowed`;
    }
  }

  if (key.type === TableAccessType.sorted && key.keyFields.length > 0) {
    // the first component of a sorted secondary key must be compared in a part of the condition
    // joined by AND, otherwise the WHERE cannot be optimized
    const first = key.keyFields[0].toUpperCase();
    const rowType = tableType.getRowType();
    const start = elementaryComponents(first, rowType)[0];
    if (isOptimizableForSortedKey(cond, c => elementaryComponents(c, rowType).includes(start)) === false) {
      return statement + ", WHERE cannot be optimized for secondary key " + name +
        ", key component " + first + " needs a comparison with =, <, <=, >, >=, BETWEEN or IS INITIAL joined by AND";
    }
  }

  if (!releaseAtLeast(input.scope.getRelease(), Release.v740sp02)) {
    const compares = cond.findAllExpressionsRecursive(Expressions.ComponentCompare).map(c => c.concatTokens().toUpperCase());
    for (const keyField of key.keyFields) {
      if (compares.find(c => c === keyField.toUpperCase() + " IS INITIAL") !== undefined) {
        return statement + ", key check with IS INITIAL cannot optimized before 7.40 SP02";
      }
    }
  }
  return undefined;
}

/** The elementary components a component of the row stands for, "S" with A and B gives "S-A" and "S-B", and "TABLE_LINE"
 *  all of them. The components of an include group are named without the group. */
export function elementaryComponents(name: string, rowType: AbstractType): string[] {
  let prefix = "";
  let suffix = "";
  let type: AbstractType = rowType;

  for (const part of name === "TABLE_LINE" ? [] : name.split("-")) {
    if (type instanceof VoidType || type instanceof UnknownType) {
      break;
    }
    const component = type instanceof StructureType
      ? type.getComponents().find(c => c.name.toUpperCase() === part) : undefined;
    if (component === undefined) {
      return [name];
    } else if (component.asInclude === true) {
      suffix = (component.suffix || "").toUpperCase() + suffix;
    } else {
      prefix += (prefix === "" ? "" : "-") + part + suffix;
      suffix = "";
    }
    type = component.type;
  }

  return expandStructure(prefix, suffix, type);
}

function expandStructure(prefix: string, suffix: string, type: AbstractType): string[] {
  if (!(type instanceof StructureType)) {
    return [prefix === "" ? "TABLE_LINE" : prefix];
  }
  // the components of an include group are also components of the structure itself
  return type.getComponents().filter(c => c.asInclude !== true)
    .flatMap(c => expandStructure((prefix === "" ? "" : prefix + "-") + c.name.toUpperCase() + suffix, "", c.type));
}

/** an offset or a length is not expected on a component of type string or xstring in the WHERE, true if reported */
export function checkWhereStringOffset(cond: ExpressionNode, rowType: AbstractType | undefined, input: SyntaxInput): boolean {
  for (const compare of cond.findAllExpressions(Expressions.ComponentCompare)) {
    const chain = compare.findDirectExpression(Expressions.ComponentChainSimple);
    if (chain === undefined
        || (chain.findDirectExpression(Expressions.FieldOffset) === undefined
        && chain.findDirectExpression(Expressions.FieldLength) === undefined)) {
      continue;
    }
    let type: AbstractType | undefined = rowType;
    for (const child of chain.getChildren()) {
      if (child.get() instanceof Expressions.ComponentName) {
        const name = child.concatTokens();
        if (name.toUpperCase() !== "TABLE_LINE") {
          type = type instanceof StructureType ? type.getComponentByName(name) : undefined;
        }
      } else if (child.get() instanceof Expressions.Dereference || child.concatTokens() === "->") {
        type = undefined;
      }
    }
    if (type instanceof StringType || type instanceof XStringType) {
      const message = "Offsets or lengths cannot be specified for fields of type \"STRING\" or \"XSTRING\" in the current statement";
      input.issues.push(syntaxIssue(input, chain.getFirstToken(), message));
      return true;
    }
  }
  return false;
}
