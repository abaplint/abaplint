import * as Expressions from "../../2_statements/expressions";
import * as Statements from "../../2_statements/statements";
import * as Structures from "../../3_structures/structures";
import {StructureNode} from "../../nodes";
import {IStructureComponent, StructureType} from "../../types/basic";
import {IdentifierMeta, TypedIdentifier} from "../../types/_typed_identifier";
import {ReferenceType} from "../_reference";
import {EnumType} from "../../types/basic/enum_type";
import {ScopeType} from "../_scope_type";
import {SyntaxInput} from "../_syntax_input";
import {AssertError} from "../assert_error";

export class TypeEnum {
  public runSyntax(node: StructureNode, input: SyntaxInput): {values: TypedIdentifier[], types: TypedIdentifier[]} {
    let values: TypedIdentifier[] = [];
    // enumerated constants and the enumerated structure are constants, like the ones of CONSTANTS
    const meta = [IdentifierMeta.Enum, IdentifierMeta.ReadOnly, IdentifierMeta.Static];
    const types: TypedIdentifier[] = [];

    if (!(node.get() instanceof Structures.TypeEnum)) {
      throw new AssertError("TypeEnum, unexpected type");
    }

    const begin = node.findDirectStatement(Statements.TypeEnumBegin);
    if (begin === undefined) {
      throw new AssertError("TypeEnum, unexpected type, begin");
    }

    const name = begin.findFirstExpression(Expressions.NamespaceSimpleName);
    let qualifiedName = name?.concatTokens();
    if (qualifiedName !== undefined
        && (input.scope.getType() === ScopeType.ClassDefinition
          || input.scope.getType() === ScopeType.Interface)) {
      qualifiedName = input.scope.getName() + "=>" + qualifiedName;
    }
    // the enumerated constants have the enumerated type, not its base type
    const etype = new EnumType({qualifiedName: qualifiedName});

    for (const type of node.findDirectStatements(Statements.Type)) {
      const expr = type.findFirstExpression(Expressions.NamespaceSimpleName);
      if (expr === undefined) {
        continue;
      }
      const token = expr.getFirstToken();
      values.push(new TypedIdentifier(token, input.filename, etype, meta));
    }
    for (const type of node.findDirectStatements(Statements.TypeEnum)) {
      const expr = type.findFirstExpression(Expressions.NamespaceSimpleName);
      if (expr === undefined) {
        continue;
      }
      const token = expr.getFirstToken();
      values.push(new TypedIdentifier(token, input.filename, etype, meta));
    }

    const baseType = begin.findExpressionAfterToken("TYPE")?.getFirstToken();
    const baseName = baseType?.getStr();
    if (baseType && baseName) {
      const found = input.scope.findType(baseName);
      if (found) {
        input.scope.addReference(baseType, found, ReferenceType.TypeReference, input.filename);
      }
    }

    if (name) {
      const id = new TypedIdentifier(name.getFirstToken(), input.filename, etype, [IdentifierMeta.Enum]);
      input.scope.addType(id);
      types.push(id);
    }

    const stru = begin.findExpressionAfterToken("STRUCTURE");
    if (stru) {
      const components: IStructureComponent[] = [];
      for (const r of values) {
        components.push({
          name: r.getName(),
          type: r.getType(),
        });
      }
      values = [];
      const id = new TypedIdentifier(stru.getFirstToken(), input.filename, new StructureType(components), meta);
      values.push(id);
    }

    return {values, types};
  }
}