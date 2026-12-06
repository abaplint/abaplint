import * as Expressions from "../../2_statements/expressions";
import {StatementNode} from "../../nodes";
import {IdentifierMeta, TypedIdentifier} from "../../types/_typed_identifier";
import {BasicTypes} from "../basic_types";
import {UnknownType} from "../../types/basic/unknown_type";
import {StatementSyntax} from "../_statement_syntax";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";
import {voidIfGeneric} from "../_generic_definition";
import {VoidType} from "../../types/basic";
import {Identifier as TokenIdentifier} from "../../1_lexer/tokens";

export class FieldSymbol implements StatementSyntax {
  public runSyntax(node: StatementNode, input: SyntaxInput): void {
    const fs = node.findFirstExpression(Expressions.FieldSymbol);
    let fsname = fs?.getFirstToken();
    if (fs === undefined || fsname === undefined) {
      return;
    }
    // name with dash, eg. "<data-foo>", tokens expanded from a macro all have the same position
    const name = fs.getChildren().map(c => c.getFirstToken().getStr()).join("");
    if (fs.getChildren().length > 1) {
      fsname = new TokenIdentifier(fsname.getStart(), name);
    }

    if (name.length > 30) {
      const message = "FIELD-SYMBOLS name too long, " + name;
      input.issues.push(syntaxIssue(input, fsname, message));
    }

    if (node.getChildren().length === 5) {
      // no type specified
      input.scope.addIdentifier(new TypedIdentifier(fsname, input.filename, VoidType.get("FS-SIMPLE")));
      return;
    }

    const bfound = new BasicTypes(input).parseType(node);
    if (bfound) {
      // TYPE may name a generic type, LIKE may not: "FIELD-SYMBOLS <row> LIKE LINE OF <tab>" with
      // <tab> TYPE STANDARD TABLE does not activate, the same as "DATA ... LIKE" on it
      const like = node.findDirectExpression(Expressions.Type)?.getFirstToken().getStr().toUpperCase() === "LIKE";
      const message = "FIELD-SYMBOLS cannot be LIKE a generic type, " + fs.concatTokens();
      const generic = like ? voidIfGeneric(fsname, bfound, message, node, input) : undefined;
      const meta = FieldSymbol.isGenericLength(node) ? [IdentifierMeta.GenericLength] : [];
      input.scope.addIdentifier(generic ?? new TypedIdentifier(fsname, input.filename, bfound, meta));
      return;
    }

    input.scope.addIdentifier(new TypedIdentifier(fsname, input.filename, new UnknownType("Fieldsymbol, fallback")));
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
    const name = type.findDirectExpression(Expressions.TypeName)?.concatTokens().toUpperCase();
    return name === "C" || name === "N" || name === "X" || name === "P";
  }
}
