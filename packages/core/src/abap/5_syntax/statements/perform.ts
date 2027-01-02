import * as Expressions from "../../2_statements/expressions";
import * as Statements from "../../2_statements/statements";
import {ExpressionNode, StatementNode} from "../../nodes";
import {ReferenceType} from "../_reference";
import {Source} from "../expressions/source";
import {StatementSyntax} from "../_statement_syntax";
import {Target} from "../expressions/target";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";
import {AssertError} from "../assert_error";
import {Dynamic} from "../expressions/dynamic";
import {AbstractType} from "../../types/basic/_abstract_type";
import {IntegerType} from "../../types/basic";
import {TypeUtils} from "../_type_utils";
import {findSubstring, fitsParameter, fitsStructureTyping, hasGenericLength, Substring} from "../_substring_parameter";
import {IdentifierMeta, TypedIdentifier} from "../../types/_typed_identifier";
import {removeEscape} from "../../4_file_information/_identifier";

type Parameter = {
  node: ExpressionNode,
  type: AbstractType | undefined,
  substring?: Substring,
  /** a field symbol typed c, n, x or p without a length, its type has the length 1 */
  genericLength?: boolean,
};

export class Perform implements StatementSyntax {
  public runSyntax(node: StatementNode, input: SyntaxInput): void {
    if (!(node.get() instanceof Statements.Perform)) {
      throw new AssertError("checkPerform unexpected node type");
    }

    ////////////////////////////
    // check parameters are defined

    const changing: Parameter[] = [];
    for (const c of node.findDirectExpressions(Expressions.PerformChanging)) {
      for (const s of c.findDirectExpressions(Expressions.Target)) {
        // a read-only variable as actual parameter is a runtime error only if the FORM changes it
        const type = Target.runSyntax(s, input, "variables");
        changing.push({node: s, type, substring: findSubstring(s, input), genericLength: hasGenericLength(s, input)});
      }
    }
    const tables: Parameter[] = [];
    for (const t of node.findDirectExpressions(Expressions.PerformTables)) {
      for (const s of t.findDirectExpressions(Expressions.Source)) {
        tables.push({node: s, type: Source.runSyntax(s, input)});
      }
    }
    const using: Parameter[] = [];
    for (const u of node.findDirectExpressions(Expressions.PerformUsing)) {
      for (const s of u.findDirectExpressions(Expressions.SimpleSource3)) {
        const type = Source.runSyntax(s, input);
        const chain = s.findDirectExpression(Expressions.FieldChain);
        using.push({
          node: s,
          type,
          substring: chain && findSubstring(chain, input),
          genericLength: chain && hasGenericLength(chain, input),
        });
      }
    }

    // "PERFORM (name) IN PROGRAM (name)"
    for (const d of node.findDirectExpressions(Expressions.Dynamic)) {
      Dynamic.runSyntax(d, input);
    }

    // PERFORM n OF subr1 subr2 ...
    const position = node.findDirectExpression(Expressions.SimpleSource3);
    if (position) {
      const type = Source.runSyntax(position, input);
      if (new TypeUtils(input.scope).isAssignable(type, IntegerType.get()) === false) {
        const message = "PERFORM ... OF, the position must be numeric";
        input.issues.push(syntaxIssue(input, position.getFirstToken(), message));
        return;
      }
    }

    ////////////////////////////
    // find FORM definition

    if (node.findFirstExpression(Expressions.IncludeName)) {
      return; // in external program, not checked, todo
    }

    if (node.findFirstExpression(Expressions.Dynamic)) {
      return; // todo, maybe some parts can be checked
    }

    // more than one name is only possible after OF, each of the FORMs might be called
    for (const expr of node.findDirectExpressions(Expressions.FormName)) {
      this.checkForm(node, expr, {tables, usingChanging: using.concat(changing)}, input);
    }
  }

  private checkForm(node: StatementNode, expr: ExpressionNode,
                    actual: {tables: Parameter[], usingChanging: Parameter[]}, input: SyntaxInput): void {
    const name = removeEscape(expr.concatTokens());

    const found = input.scope.findFormDefinition(name);
    if (found === undefined) {
      const message = "FORM definition \"" + name + "\" not found";
      input.issues.push(syntaxIssue(input, expr.getFirstToken(), message));
      return;
    }

    input.scope.addReference(expr.getFirstToken(), found, ReferenceType.FormReference, input.filename);

    ////////////////////////////
    // check parameters match

    // deferred, the FORM might be defined after the PERFORM, its parameters are only typed
    // once the FORM statement itself has been traversed
    input.deferred.push(() => {
      // look up again, the definition is replaced when the FORM statement is traversed
      const def = input.scope.findFormDefinition(name) ?? found;
      if (this.checkParameters(node, actual.tables, def.getTablesParameters(), "TABLES", input) === false) {
        return;
      }
      // USING and CHANGING are interchangeable, the actual parameters form a single positional list
      const formal = def.getUsingParameters().concat(def.getChangingParameters());
      this.checkParameters(node, actual.usingChanging, formal, "USING/CHANGING", input);
    });
  }

  // returns false if an issue was reported
  private checkParameters(node: StatementNode, actual: Parameter[], formal: readonly TypedIdentifier[],
                          kind: string, input: SyntaxInput): boolean {

    if (actual.length !== formal.length) {
      const message = `PERFORM, expected ${formal.length} ${kind} parameters, found ${actual.length}`;
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return false;
    }

    const typeUtils = new TypeUtils(input.scope);
    for (let i = 0; i < actual.length; i++) {
      const {node: source, type, substring, genericLength} = actual[i];
      if (type === undefined) {
        continue;
      }
      const parameter = formal[i];
      const structureTyping = parameter.getMeta().includes(IdentifierMeta.FormParameterStructure);
      let assignable: boolean;
      if (substring !== undefined) {
        assignable = structureTyping
          ? fitsStructureTyping(substring, parameter.getType())
          : fitsParameter(substring, parameter.getType());
      } else {
        assignable = structureTyping
          // the length is only known at runtime, the structure is checked there
          ? genericLength === true || typeUtils.isAssignableStructureTyping(type, parameter.getType(), source)
          : typeUtils.isAssignableStrict(type, parameter.getType(), source);
      }
      if (assignable === false) {
        const message = `PERFORM parameter type not compatible, ${parameter.getName()}`;
        input.issues.push(syntaxIssue(input, source.getFirstToken(), message));
        return false;
      }
    }

    return true;
  }
}