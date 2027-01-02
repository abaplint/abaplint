import {Issue} from "../../issue";
import {Severity} from "../../severity";
import {IEdit} from "../../edit_helper";
import {AbstractToken} from "../1_lexer/tokens/abstract_token";
import {INode} from "../nodes/_inode";
import {CurrentScope} from "./_current_scope";
import {AbstractType} from "../types/basic/_abstract_type";
import {removeEscape} from "../4_file_information/_identifier";

export const CheckSyntaxKey = "check_syntax";

// note: these typically doesnt change during the traversal
// so nothing to garbage collect
export type SyntaxInput = {
  scope: CurrentScope,
  /** of the innermost CASE around the statement, set by it: the type of its operand, which the values after WHEN
   * are compared with. undefined for the result of an arithmetic expression */
  caseOperand?: {type?: AbstractType},
  filename: string,
  issues: Issue[],
  /** checks which can only run once the full object has been traversed, eg. PERFORM parameters,
   * the FORM might be defined after the PERFORM */
  deferred: (() => void)[],
  /** the substring length of an operand which can be 0, see allowEmptySubstring */
  emptySubstring?: INode,
  /** the source which is passed to a formal parameter of a method or an event, where "CONV #( ref )" is possible for
   * a parameter which is a reference. An expression nested in it is not the actual parameter */
  actualParameter?: INode,
  /** the statement is inside a LOOP structure */
  inLoop?: boolean,
  /** the statement is inside any loop structure, LOOP, DO, WHILE, SELECT etc. */
  inAnyLoop?: boolean,
  /** the statement is inside a LOOP over the extract dataset, "LOOP.", where "sum(field)" is the total of the field */
  inExtractLoop?: boolean,
  /** of the TRY, CATCH and CLEANUP blocks around the statement, the innermost one is a CATCH block */
  inCatch?: boolean,
};

export function syntaxIssue(input: SyntaxInput, token: AbstractToken, message: string, fix?: IEdit) {
  return Issue.atTokenFilename(input.filename, token, message, CheckSyntaxKey, Severity.Error, fix);
}

/** reports the name when it is already in supplied, then adds it: "Exception "X" is supplied more than once" */
export function checkSuppliedOnce(input: SyntaxInput, token: AbstractToken | undefined, name: string | undefined,
                                  supplied: Set<string>, what: string): void {
  if (token === undefined || name === undefined) {
    return;
  } else if (supplied.has(name)) {
    input.issues.push(syntaxIssue(input, token, `${what} "${name}" is supplied more than once`));
  }
  supplied.add(name);
}

/** the name in front of "=>" is looked up as a class or interface only, data objects are not considered.
 * Call when no class or interface of the name was found: if a data object of the name is visible,
 * it is not an unknown global class, so report it. Returns true if an issue was added */
export function dataObjectBeforeStaticArrow(input: SyntaxInput, token: AbstractToken): boolean {
  const name = removeEscape(token.getStr());
  if (input.scope.findVariable(name) === undefined) {
    return false;
  }
  const message = `"${name}" is not a class or interface, => cannot be used with a data object`;
  input.issues.push(syntaxIssue(input, token, message));
  return true;
}
