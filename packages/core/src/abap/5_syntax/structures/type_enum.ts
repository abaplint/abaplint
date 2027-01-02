import * as Expressions from "../../2_statements/expressions";
import * as Statements from "../../2_statements/statements";
import * as Structures from "../../3_structures/structures";
import {StructureNode} from "../../nodes";
import {IntegerType, IStructureComponent, StructureType, UnknownType} from "../../types/basic";
import {Identifier, removeEscape} from "../../4_file_information/_identifier";
import {BasicTypes} from "../basic_types";
import {IdentifierMeta, TypedIdentifier} from "../../types/_typed_identifier";
import {EnumConstant, EnumType} from "../../types/basic/enum_type";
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
    let qualifiedName = name && removeEscape(name.concatTokens());
    if (qualifiedName !== undefined
        && (input.scope.getType() === ScopeType.ClassDefinition
          || input.scope.getType() === ScopeType.Interface)) {
      qualifiedName = input.scope.getName() + "=>" + qualifiedName;
    }
    const baseName = begin.findExpressionAfterToken("TYPE");
    let base = baseName ? new BasicTypes(input).resolveTypeName(baseName) : IntegerType.get();
    if (base instanceof UnknownType) {
      base = undefined;
    }

    // without VALUE a constant is a normal TYPES statement
    const constants: EnumConstant[] = [];
    for (const statement of node.findDirectStatements(Statements.Type).concat(node.findDirectStatements(Statements.TypeEnum))) {
      const token = statement.findFirstExpression(Expressions.NamespaceSimpleName)?.getFirstToken();
      if (token !== undefined) {
        const valueNode = statement.findDirectExpression(Expressions.Value);
        if (valueNode) {
          // the constant behind VALUE gets its reference
          new BasicTypes(input).findValue(statement);
        }
        const value = valueNode?.concatTokens().replace(/^VALUE\s+/i, "");
        constants.push({identifier: new Identifier(token, input.filename), value});
      }
    }

    // the enumerated constants have the enumerated type, not its base type
    const etype = new EnumType({qualifiedName: qualifiedName}, base, constants);
    for (const {identifier} of constants) {
      values.push(new TypedIdentifier(identifier.getToken(), input.filename, etype, meta));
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