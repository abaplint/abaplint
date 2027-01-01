import {Identifier, removeEscape} from "../4_file_information/_identifier";
import {IEventDefinition} from "./_event_definition";
import * as Expressions from "../2_statements/expressions";
import {Visibility} from "../4_file_information/visibility";
import {StatementNode} from "../nodes/statement_node";
import {Events} from "../2_statements/statements/events";
import {TypedIdentifier, IdentifierMeta} from "./_typed_identifier";
import {MethodParam as MethodParamExpression} from "../2_statements/expressions";
import {MethodParam} from "../5_syntax/expressions/method_param";
import {ScopeType} from "../5_syntax/_scope_type";
import {SyntaxInput, syntaxIssue} from "../5_syntax/_syntax_input";

export class EventDefinition extends Identifier implements IEventDefinition {
  private readonly parameters: TypedIdentifier[];
  private readonly is_static: boolean;

  public constructor(node: StatementNode, _visibility: Visibility, input: SyntaxInput) {
    if (!(node.get() instanceof Events)) {
      throw new Error("MethodDefinition, expected MethodDef as part of input node");
    }
    const found = node.findFirstExpression(Expressions.EventName);
    if (found === undefined) {
      throw new Error("MethodDefinition, expected MethodDef as part of input node");
    }
    super(found.getFirstToken(), input.filename);

    this.parameters = [];
    this.is_static = node.getFirstToken().getStr().toUpperCase() === "CLASS";

    // need the scope for LIKE typing, as for the parameters of methods
    input.scope.push(ScopeType.MethodDefinition, "event definition", node.getStart(), input.filename);
    try {
      this.parse(node, input);
    } finally {
      input.scope.pop(node.getEnd());
    }
  }

  public getParameters(): readonly TypedIdentifier[] {
    return this.parameters;
  }

  public isStatic(): boolean {
    return this.is_static;
  }

///////////////

  private parse(node: StatementNode, input: SyntaxInput) {
    const defaultErrors = MethodParam.runDefaults(node, input);
    for (const e of node.findAllExpressions(MethodParamExpression)) {
      const name = removeEscape(e.findDirectExpression(Expressions.MethodParamName)?.concatTokens() ?? "");
      if (MethodParam.isPassByValue(e) === false) {
        input.issues.push(syntaxIssue(input, e.getFirstToken(), "Event parameter " + name + " must be passed by VALUE"));
      }
      // instance events have an implicit output parameter SENDER
      if (this.is_static === false && name.toUpperCase() === "SENDER") {
        input.issues.push(syntaxIssue(input, e.getFirstToken(), "Event parameter " + name + " is implicitly declared"));
      }

      const id = MethodParam.runSyntax(e, input, [IdentifierMeta.EventParameter, IdentifierMeta.PassByValue], defaultErrors);
      const upper = id.getName().toUpperCase();
      if (this.parameters.some(p => p.getName().toUpperCase() === upper)) {
        input.issues.push(syntaxIssue(input, id.getToken(), `Event parameter "${upper}" already defined`));
        continue;
      }
      input.scope.addIdentifier(id);
      this.parameters.push(id);
    }
  }

}
