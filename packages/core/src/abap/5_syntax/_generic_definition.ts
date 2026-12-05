import {AbstractToken} from "../1_lexer/tokens/abstract_token";
import {StatementNode} from "../nodes";
import {TypedIdentifier} from "../types/_typed_identifier";
import {VoidType} from "../types/basic";
import {AbstractType} from "../types/basic/_abstract_type";
import {CheckSyntaxKey, SyntaxInput, syntaxIssue} from "./_syntax_input";

/** DATA, STATICS, TYPES etc. need a complete type: a generic type is reported, and the returned identifier is void
 * typed to avoid follow-up errors. Undefined when the type is fine */
export function voidIfGeneric(token: AbstractToken, type: AbstractType, message: string,
                              node: StatementNode, input: SyntaxInput): TypedIdentifier | undefined {
  if (type.isGeneric() === false || type.containsVoid() === true) {
    return undefined;
  }
  input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
  return new TypedIdentifier(token, input.filename, VoidType.get(CheckSyntaxKey));
}
