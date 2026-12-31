import * as Expressions from "../abap/2_statements/expressions";
import * as Statements from "../abap/2_statements/statements";
import {ExpressionNode, StatementNode} from "../abap/nodes";
import {AbstractToken} from "../abap/1_lexer/tokens/abstract_token";
import {ReferenceType} from "../abap/5_syntax/_reference";
import {ISpaghettiScope} from "../abap/5_syntax/_spaghetti_scope";
import {ABAPFile} from "../abap/abap_file";
import {ClassDefinition, MethodDefinition} from "../abap/types";
import {IMethodParameters} from "../abap/types/_method_parameters";
import {TypedIdentifier} from "../abap/types/_typed_identifier";
import {findConstructor, positionKey, resolvedAt} from "./_type_lookup";

export interface IActualParameter {
  formal: TypedIdentifier;
  /** a Source for an importing parameter, a Target for the other ones */
  actual: ExpressionNode;
}

/** The actual parameters of the method and constructor calls in a statement, with the formal parameters they are passed to.
 *  "methods" are the ones referenced in the file, from methodReferences( ) */
export function actualParameters(statement: StatementNode, file: ABAPFile, methods: Map<string, MethodDefinition>,
                                 spaghetti: ISpaghettiScope): IActualParameter[] {
  return [...methodCalls(statement, methods).flat(), ...ofConstructors(statement, file, spaghetti)];
}

/** The actual parameters of the method calls in a statement, one list for each call */
export function methodCalls(statement: StatementNode, methods: Map<string, MethodDefinition>): IActualParameter[][] {
  const ret: IActualParameter[][] = [];
  const add = (name: AbstractToken | undefined, call: ExpressionNode | undefined) => {
    const method = name ? methods.get(positionKey(name.getStart())) : undefined;
    if (method !== undefined && call !== undefined) {
      ret.push(ofCall(call, method.getParameters()));
    }
  };

  for (const call of statement.findAllExpressionsRecursive(Expressions.MethodCall)) {
    add(call.findDirectExpression(Expressions.MethodName)?.getFirstToken(), call.findDirectExpression(Expressions.MethodCallParam));
  }
  if (statement.get() instanceof Statements.Call) {
    // CALL METHOD
    const body = statement.findDirectExpression(Expressions.MethodCallBody);
    add(statement.findDirectExpression(Expressions.MethodSource)?.getLastToken(),
        body?.findDirectExpression(Expressions.MethodCallParam) ?? body);
  }
  return ret;
}

function ofConstructors(statement: StatementNode, file: ABAPFile, spaghetti: ISpaghettiScope): IActualParameter[] {
  const ret: IActualParameter[] = [];
  const add = (name: AbstractToken | undefined, call: ExpressionNode | StatementNode) => {
    const scope = name ? spaghetti.lookupPosition(name.getStart(), file.getFilename()) : undefined;
    if (name === undefined || scope === undefined) {
      return;
    }
    const resolved = resolvedAt(scope, name.getStart(), [ReferenceType.ConstructorReference]);
    // there is no constructor reference for RAISE
    const definition = resolved instanceof ClassDefinition ? resolved
      : statement.get() instanceof Statements.Raise && call === statement ? scope.findClassDefinition(name.getStr()) : undefined;
    const parameters = findConstructor(definition, scope)?.getParameters();
    if (parameters !== undefined) {
      ret.push(...ofCall(call, parameters));
    }
  };

  for (const neww of statement.findAllExpressionsRecursive(Expressions.NewObject)) {
    add(neww.findDirectExpression(Expressions.TypeNameOrInfer)?.getFirstToken(), neww);
  }
  if (statement.get() instanceof Statements.CreateObject || statement.get() instanceof Statements.Raise) {
    const name = statement.findDirectExpression(Expressions.ClassName) ?? statement.findDirectExpression(Expressions.Target);
    add(name?.getFirstToken(), statement);
  }
  return ret;
}

/** the arguments of a call: a single source, "name = source", or the ones behind EXPORTING, IMPORTING, CHANGING and RECEIVING */
function ofCall(call: ExpressionNode | StatementNode, parameters: IMethodParameters): IActualParameter[] {
  const ret: IActualParameter[] = [];
  const add = (formals: readonly TypedIdentifier[], name: string | undefined, actual: ExpressionNode | undefined) => {
    const formal = formals.find(p => p.getName().toUpperCase() === name?.toUpperCase());
    if (formal !== undefined && actual !== undefined) {
      ret.push({formal, actual});
    }
  };

  // the single source of RAISE EXCEPTION is no argument
  if (call instanceof ExpressionNode) {
    add(parameters.getImporting(), parameters.getDefaultImporting(), call.findDirectExpression(Expressions.Source));
  }
  const long = call.findDirectExpression(Expressions.MethodParameters) ?? call;
  for (const p of long.findDirectExpression(Expressions.ParameterListS)?.findDirectExpressions(Expressions.ParameterS) ?? []) {
    add(parameters.getImporting(), p.findDirectExpression(Expressions.ParameterName)?.concatTokens(),
        p.findDirectExpression(Expressions.Source));
  }

  const returning = parameters.getReturning();
  const targets = [...parameters.getExporting(), ...parameters.getChanging(), ...returning ? [returning] : []];
  const received = [...long.findDirectExpressions(Expressions.ParameterListT), long]
    .flatMap(l => l.findDirectExpressions(Expressions.ParameterT));
  for (const p of received) {
    add(targets, p.findDirectExpression(Expressions.ParameterName)?.concatTokens(), p.findDirectExpression(Expressions.Target));
  }
  return ret;
}
