import * as Expressions from "../2_statements/expressions";
import {ExpressionNode, StatementNode} from "../nodes";
import {AbstractType} from "../types/basic/_abstract_type";
import {ITableKey, StringType, StructureType, TableAccessType, TableType, XStringType} from "../types/basic";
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
    if (isOptimizableForSortedKey(cond, first) === false) {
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
