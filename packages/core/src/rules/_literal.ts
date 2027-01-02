import * as Statements from "../abap/2_statements/statements";
import * as Expressions from "../abap/2_statements/expressions";
import {ABAPFile} from "../abap/abap_file";
import {ISpaghettiScope} from "../abap/5_syntax/_spaghetti_scope";
import {ReferenceType} from "../abap/5_syntax/_reference";
import {ExpressionNode, StatementNode, TokenNode} from "../abap/nodes";
import {AbstractToken} from "../abap/1_lexer/tokens/abstract_token";
import {IdentifierMeta} from "../abap/types/_typed_identifier";
import {AbstractType} from "../abap/types/basic/_abstract_type";
import {findTypedIdentifier, nodeChainType, typedIdentifierAt} from "./_type_lookup";

/** the content of a literal, and whether it was written as a number */
export interface ILiteral {
  value: string;
  integer: boolean;
}

/** A value and the type of what it is assigned to, from DATA and CONSTANTS, optionally STATICS, ... VALUE value,
 * and from target = value with a single target. Undefined for other statements */
export function assignedValue(statement: StatementNode, file: ABAPFile, spaghetti: ISpaghettiScope,
                              withStatics: boolean): {node: ExpressionNode, type: AbstractType | undefined} | undefined {
  const get = statement.get();
  if (get instanceof Statements.Data || get instanceof Statements.Constant
      || (withStatics === true && get instanceof Statements.Static)) {
    const name = statement.findDirectExpression(Expressions.DataDefinition)?.findDirectExpression(Expressions.DefinitionName)
      ?? statement.findDirectExpression(Expressions.DefinitionName);
    const value = statement.findFirstExpression(Expressions.Value);
    if (name === undefined || value === undefined) {
      return undefined;
    }
    const token = name.getFirstToken();
    const found = spaghetti.lookupPosition(token.getStart(), file.getFilename())?.findVariable(token.getStr());
    if (found === undefined || found.getStart().equals(token.getStart()) === false) {
      return undefined;
    }
    return {node: value, type: found.getType()};
  } else if (get instanceof Statements.Move) {
    const targets = statement.findDirectExpressions(Expressions.Target);
    const source = statement.findDirectExpression(Expressions.Source);
    if (targets.length !== 1 || source === undefined) {
      return undefined;
    }
    return {node: source, type: nodeChainType(targets[0], spaghetti, file)};
  }
  return undefined;
}

/** the type a constructor expression like VALUE or CONV constructs: the inferred or the named type */
export function constructorType(file: ABAPFile, typeNode: ExpressionNode, spaghetti: ISpaghettiScope): AbstractType | undefined {
  const token = typeNode.getFirstToken();
  const scope = spaghetti.lookupPosition(token.getStart(), file.getFilename());
  if (token.getStr() === "#") {
    return typedIdentifierAt(scope, token.getStart(), [ReferenceType.InferredType])?.getType();
  }
  return scope?.findType(typeNode.concatTokens())?.getType();
}

/** the content of a character or integer literal that is the whole node, undefined for anything else */
export function literalValue(node: ExpressionNode): ILiteral | undefined {
  // VALUE literal of DATA and CONSTANTS has the keyword in front
  const expected = node.get() instanceof Expressions.Value ? 2 : 1;
  if (node.getChildren().length !== expected) {
    return undefined;
  }
  const constant = node.findDirectExpression(Expressions.Constant);
  return constant ? constantValue(constant) : undefined;
}

/** the content of a Constant that is a character or integer literal, undefined for anything else */
export function constantValue(constant: ExpressionNode): ILiteral | undefined {
  if (constant.getChildren().length !== 1) {
    return undefined;
  }
  const integer = constant.findDirectExpression(Expressions.Integer);
  if (integer !== undefined) {
    return {value: integer.getTokens().map(t => t.getStr()).join(""), integer: true};
  }
  const strings = constant.findDirectExpression(Expressions.ConstantString);
  if (strings === undefined || strings.getChildren().length !== 1) {
    return undefined;
  }
  const str = strings.getFirstToken().getStr();
  const quote = str.charAt(0);
  if (quote !== "'" && quote !== "`") {
    return undefined;
  }
  return {value: str.slice(1, -1).split(quote + quote).join(quote), integer: false};
}

/** the name in "('NAME')", "(`NAME`)", "(constant)" or "(class=>constant)" in upper case, undefined for anything else */
export function dynamicName(dynamic: ExpressionNode | TokenNode, spaghetti: ISpaghettiScope, file: ABAPFile): string | undefined {
  if (!(dynamic instanceof ExpressionNode) || !(dynamic.get() instanceof Expressions.Dynamic)) {
    return undefined;
  }
  const literal = dynamic.findDirectExpression(Expressions.Constant);
  const chain = dynamic.findDirectExpression(Expressions.FieldChain)?.getChildren() ?? [];
  let name: string | undefined = undefined;
  if (literal !== undefined) {
    name = constantValue(literal)?.value;
  } else if (chain.length === 1 || (chain.length === 3 && chain[0].get() instanceof Expressions.ClassName)) {
    const identifier = findTypedIdentifier(chain[chain.length - 1].getFirstToken().getStart(), spaghetti, file);
    const value = identifier?.getValue();
    if (typeof value === "string" && identifier?.getMeta().includes(IdentifierMeta.ReadOnly) === true) {
      name = /^(['`])(.*)\1$/.exec(value)?.[2];
    }
  }
  name = name?.trim().toUpperCase();
  // names only, an absolute type name or a name with blanks is left alone
  return name !== undefined && /^[A-Z0-9_/~]+$/.test(name) ? name : undefined;
}

/** the token to report a literal at, the literal itself also behind the VALUE keyword */
export function literalToken(node: ExpressionNode): AbstractToken {
  return node.findDirectExpression(Expressions.Constant)?.getFirstToken() ?? node.getFirstToken();
}
