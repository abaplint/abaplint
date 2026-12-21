import * as Expressions from "../abap/2_statements/expressions";
import {ExpressionNode, TokenNode} from "../abap/nodes";
import {Dash, InstanceArrow, StaticArrow} from "../abap/1_lexer/tokens";
import {AbstractToken} from "../abap/1_lexer/tokens/abstract_token";
import {ISpaghettiScope, ISpaghettiScopeNode} from "../abap/5_syntax/_spaghetti_scope";
import {ReferenceType} from "../abap/5_syntax/_reference";
import {TypedIdentifier} from "../abap/types/_typed_identifier";
import {Identifier} from "../abap/4_file_information/_identifier";
import {AbstractType} from "../abap/types/basic/_abstract_type";
import {DataReference, StructureType, TableType} from "../abap/types/basic";
import {ABAPFile} from "../abap/abap_file";
import {Position} from "../position";
import {VirtualPosition} from "../virtual_position";
import {MethodDefinition} from "../abap/types";
import {IClassDefinition} from "../abap/types/_class_definition";
import {IMethodDefinition} from "../abap/types/_method_definition";

/** What the reference at the position resolves to, optionally only references of the given types */
export function resolvedAt(scope: ISpaghettiScopeNode | undefined, start: Position,
                           types?: ReferenceType[]): Identifier | undefined {
  for (const r of scope?.getData().references ?? []) {
    if (r.position.getStart().equals(start) && (types === undefined || types.includes(r.referenceType))) {
      return r.resolved;
    }
  }
  return undefined;
}

/** The data object a reference at the position resolves to, optionally only references of the given types */
export function typedIdentifierAt(scope: ISpaghettiScopeNode | undefined, start: Position,
                                  types?: ReferenceType[]): TypedIdentifier | undefined {
  for (const r of scope?.getData().references ?? []) {
    if (r.position.getStart().equals(start)
        && (types === undefined || types.includes(r.referenceType))
        && r.resolved instanceof TypedIdentifier) {
      return r.resolved;
    }
  }
  return undefined;
}

/** The data object referenced at the position, looked up in the scope of the position */
export function findTypedIdentifier(start: Position, spaghetti: ISpaghettiScope, file: ABAPFile): TypedIdentifier | undefined {
  return typedIdentifierAt(spaghetti.lookupPosition(start, file.getFilename()), start);
}

/** The token at the index follows "-", "->" or "=>", so it is a component, attribute or method name, not a variable.
 * The minus of a calculation is a different token type. "~" is part of the identifier token */
export function isComponentName(tokens: readonly AbstractToken[], index: number): boolean {
  const previous = tokens[index - 1];
  return previous instanceof Dash || previous instanceof InstanceArrow || previous instanceof StaticArrow;
}

/** The FieldChain of a Source that is only a field chain, or a Target as it is, else undefined */
export function operandChain(node: ExpressionNode): ExpressionNode | undefined {
  if (node.get() instanceof Expressions.Target) {
    return node;
  }
  return node.getChildren().length === 1 ? node.findDirectExpression(Expressions.FieldChain) : undefined;
}

/** The type of a chain of field, field symbol, attribute and component names, also through the header line of a
 * table and through a data reference to a structure, "ref->component", and with throughRows through dereferences
 * and table expressions. Undefined for offsets, lengths, calls, inline declarations and anything else, and when a name is not resolved */
export function chainType(children: readonly (ExpressionNode | TokenNode)[],
                          scope: ISpaghettiScopeNode | undefined, throughRows = false): AbstractType | undefined {
  let type: AbstractType | undefined = undefined;
  for (const child of children) {
    const get = child.get();
    if (get instanceof Expressions.SourceField
        || get instanceof Expressions.SourceFieldSymbol
        || get instanceof Expressions.TargetField
        || get instanceof Expressions.TargetFieldSymbol) {
      type = typedIdentifierAt(scope, child.getFirstToken().getStart())?.getType();
    } else if (get instanceof Expressions.AttributeName) {
      const referenced = type instanceof DataReference ? type.getType() : undefined;
      type = typedIdentifierAt(scope, child.getFirstToken().getStart())?.getType();
      if (type === undefined && referenced instanceof StructureType) {
        // "ref->component", the component of the structure the data reference points to
        type = referenced.getComponentByName(child.concatTokens());
      }
    } else if (get instanceof Expressions.ComponentName) {
      if (type instanceof TableType) {
        // the header line
        type = type.getRowType();
      }
      type = type instanceof StructureType ? type.getComponentByName(child.concatTokens()) : undefined;
    } else if (throughRows === true && get instanceof Expressions.Dereference) {
      type = type instanceof DataReference ? type.getType() : undefined;
    } else if (throughRows === true && get instanceof Expressions.TableExpression) {
      type = type instanceof TableType ? type.getRowType() : undefined;
    } else if (get instanceof Expressions.ClassName || get instanceof StaticArrow) {
      continue;
    } else if (!(get instanceof Dash) && !(get instanceof InstanceArrow)) {
      return undefined;
    }
    if (type === undefined) {
      return undefined;
    }
  }
  return type;
}

/** chainType( ) of a node, in the scope of its first token */
export function nodeChainType(node: ExpressionNode, spaghetti: ISpaghettiScope, file: ABAPFile,
                              throughRows = false): AbstractType | undefined {
  const scope = spaghetti.lookupPosition(node.getFirstToken().getStart(), file.getFilename());
  return chainType(node.getChildren(), scope, throughRows);
}

/** The constructor of the class, or the one it inherits from its nearest superclass with a constructor */
export function findConstructor(def: IClassDefinition | undefined,
                                scope: ISpaghettiScopeNode | undefined): IMethodDefinition | undefined {
  while (def !== undefined) {
    const method = def.getMethodDefinitions().getByName("CONSTRUCTOR");
    if (method !== undefined) {
      return method;
    }
    const sup = def.getSuperClass();
    def = sup === undefined ? undefined : scope?.findClassDefinition(sup);
  }
  return undefined;
}

/** A key for a position in a file, a position inside a macro call also includes the position in the macro */
export function positionKey(p: Position): string {
  if (p instanceof VirtualPosition) {
    return p.getRow() + ":" + p.getCol() + ":" + p.vrow + ":" + p.vcol;
  }
  return p.getRow() + ":" + p.getCol();
}

/** The methods referenced in the file, by positionKey( ) of the method name, from the scope and all below it */
export function methodReferences(scope: ISpaghettiScopeNode, filename: string,
                                 found = new Map<string, MethodDefinition>()): Map<string, MethodDefinition> {
  for (const r of scope.getData().references) {
    if (r.referenceType === ReferenceType.MethodReference
        && r.position.getFilename() === filename
        && r.resolved instanceof MethodDefinition) {
      found.set(positionKey(r.position.getStart()), r.resolved);
    }
  }
  for (const child of scope.getChildren()) {
    methodReferences(child, filename, found);
  }
  return found;
}
