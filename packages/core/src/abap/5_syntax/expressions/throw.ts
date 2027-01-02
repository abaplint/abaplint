import {ExpressionNode} from "../../nodes";
import * as Expressions from "../../2_statements/expressions";
import {AbstractToken} from "../../1_lexer/tokens/abstract_token";
import {VoidType} from "../../types/basic";
import {IMethodDefinition} from "../../types/_method_definition";
import {ReferenceType} from "../_reference";
import {ObjectOriented} from "../_object_oriented";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";
import {CreateObject} from "../statements/create_object";
import {MessageSource} from "./message_source";
import {MethodCallParam} from "./method_call_param";
import {MethodParameters} from "./method_parameters";
import {RaiseWith} from "./raise_with";
import {Source} from "./source";
import {removeEscape} from "../../4_file_information/_identifier";

/** THROW cx( ... ) in COND and SWITCH, the parameters are those of the constructor, as for NEW.
 *  What a message requires of the class is checked by RaiseMessage */
export class Throw {
  public static runSyntax(node: ExpressionNode, input: SyntaxInput): void {
    const classTok = node.findDirectExpression(Expressions.ClassName)?.getFirstToken();
    if (classTok === undefined) {
      return;
    }

    const constructor = Throw.findConstructor(classTok, input);
    if (constructor === undefined) {
      return;
    }

    for (const s of node.findDirectExpressions(Expressions.MessageSource)) {
      MessageSource.runSyntax(s, input);
    }
    // MESSAGE ID id NUMBER number, without TYPE
    for (const s of node.findDirectExpressions(Expressions.SimpleSource3)) {
      Source.runSyntax(s, input);
    }
    MessageSource.addIdReference(node, input);
    for (const s of node.findDirectExpressions(Expressions.RaiseWith)) {
      RaiseWith.runSyntax(s, input);
    }

    const unnamed = node.findDirectExpression(Expressions.Source);
    const parameters = node.findDirectExpression(Expressions.ParameterListS);
    if (unnamed) {
      MethodCallParam.runUnnamed(unnamed, unnamed.getFirstToken(), input, constructor);
    } else if (parameters) {
      new MethodParameters().checkExporting(parameters, input, constructor);
    } else if (!(constructor instanceof VoidType)) {
      const required = constructor.getParameters().getRequiredParameters()[0];
      if (required) {
        const message = `constructor parameter "${required.getName()}" must be supplied, ` + removeEscape(classTok.getStr());
        input.issues.push(syntaxIssue(input, classTok, message));
      }
    }
  }

  /** void if the class or its constructor is not known, undefined if the class cannot be used, it is reported */
  private static findConstructor(classTok: AbstractToken, input: SyntaxInput): IMethodDefinition | VoidType | undefined {
    const className = removeEscape(classTok.getStr());
    const def = input.scope.findClassDefinition(className);
    if (def === undefined) {
      if (input.scope.existsObject(className) !== undefined) {
        const message = "THROW, " + className + " is not a class";
        input.issues.push(syntaxIssue(input, classTok, message));
        return undefined;
      } else if (input.scope.getDDIC().inErrorNamespace(className) === true) {
        const message = "THROW, unknown class " + className;
        input.issues.push(syntaxIssue(input, classTok, message));
        return undefined;
      }
      input.scope.addReference(classTok, undefined, ReferenceType.ObjectOrientedVoidReference, input.filename,
                               {ooName: className, ooType: "Void"});
      return VoidType.get(className);
    }

    input.scope.addReference(classTok, def, ReferenceType.ObjectOrientedReference, input.filename);

    const notAllowed = def.isAbstract() === true
      ? className + " is abstract, cannot be instantiated"
      : CreateObject.checkInstantiationAllowed(def, input);
    if (notAllowed) {
      input.issues.push(syntaxIssue(input, classTok, notAllowed));
      return undefined;
    }

    return new ObjectOriented(input.scope).searchMethodName(def, "CONSTRUCTOR").method ?? VoidType.get(className);
  }
}
