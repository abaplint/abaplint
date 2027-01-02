import * as Expressions from "../../2_statements/expressions";
import {StatementNode} from "../../nodes";
import {IdentifierMeta, TypedIdentifier} from "../../types/_typed_identifier";
import {BasicTypes} from "../basic_types";
import {UnknownType} from "../../types/basic/unknown_type";
import {StatementSyntax} from "../_statement_syntax";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";
import {TypeTable} from "../expressions/type_table";
import {voidIfGeneric} from "../_generic_definition";
import {AnyType, CGenericType, CharacterType, DataReference, DataType, HexType, NGenericType, NumericType, PackedType,
  PGenericType, VoidType, XGenericType} from "../../types/basic";
import {AbstractType} from "../../types/basic/_abstract_type";
import {Identifier as TokenIdentifier} from "../../1_lexer/tokens";
import {removeEscape} from "../../4_file_information/_identifier";

export class FieldSymbol implements StatementSyntax {
  public runSyntax(node: StatementNode, input: SyntaxInput): void {
    const fs = node.findFirstExpression(Expressions.FieldSymbol);
    let fsname = fs?.getFirstToken();
    if (fs === undefined || fsname === undefined) {
      return;
    }
    // name with dash, eg. "<data-foo>", tokens expanded from a macro all have the same position
    const name = removeEscape(fs.getChildren().map(c => c.getFirstToken().getStr()).join(""));
    if (fs.getChildren().length > 1) {
      fsname = new TokenIdentifier(fsname.getStart(), name);
    }

    if (name.length > 30) {
      const message = "FIELD-SYMBOLS name too long, " + name;
      input.issues.push(syntaxIssue(input, fsname, message));
    }

    TypeTable.checkNoValue(node, "FIELD-SYMBOLS", input);
    TypeTable.checkNoReadOnly(node, "FIELD-SYMBOLS", input);

    if (node.getChildren().length === 5) {
      // no type specified
      input.scope.addIdentifier(new TypedIdentifier(fsname, input.filename, VoidType.get("FS-SIMPLE")));
      return;
    }

    const bfound = new BasicTypes(input).parseType(node);
    if (bfound) {
      // LIKE takes over a generic type, eg. "LIKE <tab>" with <tab> TYPE STANDARD TABLE, except any and data
      const like = node.findDirectExpression(Expressions.Type)?.getFirstToken().getStr().toUpperCase() === "LIKE";
      const message = "FIELD-SYMBOLS cannot be LIKE a generic type, " + removeEscape(fs.concatTokens());
      const generic = like && FieldSymbol.canTakeOver(bfound) === false
        ? voidIfGeneric(fsname, bfound, message, node, input) : undefined;
      const lengthOne = like ? FieldSymbol.lengthOne(bfound) : undefined;
      const meta = lengthOne || FieldSymbol.isGenericLength(node) ? [IdentifierMeta.GenericLength] : [];
      input.scope.addIdentifier(generic ?? new TypedIdentifier(fsname, input.filename, lengthOne ?? bfound, meta));
      return;
    }

    input.scope.addIdentifier(new TypedIdentifier(fsname, input.filename, new UnknownType("Fieldsymbol, fallback")));
  }

  /** the generic types a field symbol can get with LIKE. Not any and data, which are also the type of a parameter without
   * typing and of the rows of a generic table */
  private static canTakeOver(type: AbstractType): boolean {
    return !(type instanceof AnyType || type instanceof DataType || type instanceof DataReference);
  }

  /** LIKE something of the generic type c, n, x or p: the same type as for "TYPE c" etc., it goes with IdentifierMeta.GenericLength */
  private static lengthOne(type: AbstractType): AbstractType | undefined {
    if (type instanceof CGenericType) {
      return new CharacterType(1);
    } else if (type instanceof NGenericType) {
      return new NumericType(1);
    } else if (type instanceof XGenericType) {
      return new HexType(1);
    } else if (type instanceof PGenericType) {
      return new PackedType(8, 0);
    }
    return undefined;
  }

  /** TYPE c, n, x or p without a length: the field symbol keeps the length of what it points to */
  private static isGenericLength(node: StatementNode): boolean {
    const type = node.findDirectExpression(Expressions.Type);
    if (type === undefined
        || type.getFirstToken().getStr().toUpperCase() !== "TYPE"
        || type.findFirstExpression(Expressions.Length) !== undefined
        || type.findFirstExpression(Expressions.ConstantFieldLength) !== undefined) {
      return false;
    }
    const name = removeEscape(type.findDirectExpression(Expressions.TypeName)?.concatTokens() ?? "").toUpperCase();
    return name === "C" || name === "N" || name === "X" || name === "P";
  }
}
