import {AbstractToken} from "../abap/1_lexer/tokens/abstract_token";
import {ExpressionNode, TokenNode} from "../abap/nodes";
import {CDSAnnotation, CDSAs, CDSFunction, CDSName, CDSParametersSelect, CDSPrefixedName, CDSSource, CDSType} from "./expressions";

export type CDSParameterDeclaration = {
  name: string,
  nameNode: ExpressionNode,
  /** as written in the source without spaces, eg. "abap.char(10)" or a data element name */
  type: string,
  annotations: string[],
};

/** the parameters of a CDSWithParameters node, annotations before the name or after the type with "@<" belong to them */
export function readParameterDeclarations(withParameters: ExpressionNode): CDSParameterDeclaration[] {
  const ret: CDSParameterDeclaration[] = [];
  let current: {nameNode?: ExpressionNode, type?: string, annotations: string[]} = {annotations: []};
  const add = () => {
    if (current.nameNode !== undefined && current.type !== undefined) {
      ret.push({name: current.nameNode.concatTokens(), nameNode: current.nameNode, type: current.type, annotations: current.annotations});
    }
  };
  for (const c of withParameters.getChildren()) {
    if (c instanceof TokenNode && c.getFirstToken().getStr() === ",") {
      add();
      current = {annotations: []};
    } else if (c.get() instanceof CDSAnnotation) {
      current.annotations.push(c.concatTokens());
    } else if (c instanceof ExpressionNode && c.get() instanceof CDSName && current.nameNode === undefined) {
      // a CDSName after the type is the EXTERNAL NAME
      current.nameNode = c;
    } else if (c instanceof ExpressionNode && c.get() instanceof CDSType) {
      current.type = compactName(c);
    }
  }
  add();
  return ret;
}

/** "entity": a CDS entity, table or view, with the names of the actual parameters passed (empty if none),
 * "path": a path expression like "I_FOO( p : 1 )._Assoc", name and parameters are those of its first entity, the entity
 * selected from is the target of the last association,
 * "function": a function call whose arguments are not CDS parameter passing, so no parameters are known */
export type CDSSourceEntity = {
  /** as written, without spaces, eg. "/ABC/I_FOO" */
  name: string,
  token: AbstractToken,
} & ({kind: "entity" | "path", parameters: ExpressionNode[]} | {kind: "function"});

/** the entity of a CDSSource node and the parameters passed to it, undefined for a parenthesized join */
function readSourceEntity(source: ExpressionNode): CDSSourceEntity | undefined {
  const first = source.getFirstChild();
  if (first instanceof ExpressionNode && first.get() instanceof CDSFunction) {
    // arguments which are not CDS parameter passing, eg. "=>" with "interval 1 day"
    return {kind: "function", name: first.getFirstToken().getStr(), token: first.getFirstToken()};
  }
  if (!(first instanceof ExpressionNode) || !(first.get() instanceof CDSPrefixedName)) {
    return undefined;
  }
  const nameNode = first.getFirstChild();
  if (!(nameNode instanceof ExpressionNode)) {
    return undefined;
  }
  // the parameters of the first entity directly follow its name, later ones belong to path segments
  const children = first.getChildren();
  const list = children[1];
  const parameters = list instanceof ExpressionNode && list.get() instanceof CDSParametersSelect ? formalParameterNames(list) : [];
  const path = children.some(c => c instanceof TokenNode && c.getFirstToken().getStr() === ".");
  return {kind: path ? "path" : "entity", name: compactName(nameNode), token: nameNode.getFirstToken(), parameters};
}

/** a data source of a select, "name" is the name it is listed under in ParsedDataDefinition: the entity name, for a
 * path expression the path as written as its target is not resolved, "alias" is given with or without "AS" */
export type CDSSourceRead = {
  entity: CDSSourceEntity,
  name: string,
  alias: string | undefined,
};

/** every data source in the tree, also inside parenthesized joins and in each branch of a union */
export function readSources(tree: ExpressionNode): CDSSourceRead[] {
  const ret: CDSSourceRead[] = [];
  for (const node of tree.findAllExpressionsRecursive(CDSSource)) {
    const found = readSource(node);
    if (found !== undefined) {
      ret.push(found);
    }
  }
  return ret;
}

/** undefined for a parenthesized join, its sources are CDSSource nodes of their own */
function readSource(source: ExpressionNode): CDSSourceRead | undefined {
  const entity = readSourceEntity(source);
  if (entity === undefined) {
    return undefined;
  }
  const prefixed = source.findDirectExpression(CDSPrefixedName);
  const name = entity.kind === "path" && prefixed !== undefined ? compactName(prefixed) : entity.name;
  // "select from snwd_bpa partner" in DDIC-based views
  const alias = source.findDirectExpression(CDSAs)?.findDirectExpression(CDSName) ?? source.findDirectExpression(CDSName);
  return {entity, name, alias: alias === undefined ? undefined : compactName(alias)};
}

/** the target of an association or composition, "AS" gives its alias */
export type CDSRelationRead = {
  /** as written, without spaces, eg. "/ABC/I_FOO" */
  name: string,
  token: AbstractToken,
  alias: string | undefined,
};

export function readRelation(relation: ExpressionNode): CDSRelationRead {
  const alias = relation.findDirectExpression(CDSAs)?.findDirectExpression(CDSName);
  return {
    // the direct tokens are the name including a namespace, the parameters and the alias are expressions
    name: relation.getDirectTokens().map(t => t.getStr()).join(""),
    token: relation.getFirstToken(),
    alias: alias === undefined ? undefined : compactName(alias),
  };
}

/** the parameter named by "$parameters.name" or by the obsolete ":name", prefix and name as compact text, the prefix
 * empty for a name without prefix */
export function parameterReference(prefix: string, name: string): string | undefined {
  if (prefix.toUpperCase() === "$PARAMETERS") {
    return name;
  } else if (prefix === "" && name.startsWith(":")) {
    return name.substring(1);
  }
  return undefined;
}

/** the text of a node without spaces, eg. "/ABC/I_FOO" for a name */
export function compactName(node: ExpressionNode): string {
  return node.concatTokens().replace(/ /g, "");
}

/** in a parameter list, a name followed by ":" or "=>" is a formal parameter, other names are values */
function formalParameterNames(list: ExpressionNode): ExpressionNode[] {
  const ret: ExpressionNode[] = [];
  const children = list.getChildren();
  for (let i = 0; i < children.length - 1; i++) {
    const c = children[i];
    const next = children[i + 1].getFirstToken().getStr();
    if (c instanceof ExpressionNode && c.get() instanceof CDSName && (next === ":" || next === "=")) {
      ret.push(c);
    }
  }
  return ret;
}
