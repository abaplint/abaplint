import {ExpressionNode} from "../../nodes";
import {ObjectReferenceType, VoidType, DataReference, DataType, UnknownType, StructureType, TableType} from "../../types/basic";
import {Let} from "./let";
import {ValueBody} from "./value_body";
import {parenthesized} from "../_parenthesized_operand";
import * as Expressions from "../../2_statements/expressions";
import {AbstractType} from "../../types/basic/_abstract_type";
import {ReferenceType} from "../_reference";
import {Source} from "./source";
import {ObjectOriented} from "../_object_oriented";
import {IMethodDefinition} from "../../types/_method_definition";
import {MethodParameters} from "./method_parameters";
import {BasicTypes} from "../basic_types";
import {TypeUtils} from "../_type_utils";
import {isSourceCompatible} from "../_substring_parameter";
import {CheckSyntaxKey, SyntaxInput, syntaxIssue} from "../_syntax_input";
import {AssertError} from "../assert_error";
import {TypedIdentifier} from "../../types/_typed_identifier";
import {CreateObject} from "../statements/create_object";

export class NewObject {
  public static runSyntax(node: ExpressionNode, input: SyntaxInput, targetType: AbstractType | undefined): AbstractType {
    let ret: AbstractType | undefined = undefined;

    const typeExpr = node.findDirectExpression(Expressions.TypeNameOrInfer);
    const typeToken = typeExpr?.getFirstToken();
    if (typeToken === undefined) {
      throw new Error("NewObject, child TypeNameOrInfer not found");
    }
    const typeName = typeExpr?.concatTokens();

    if (typeName === undefined) {
      throw new AssertError("NewObject, child TypeNameOrInfer not found");
    } else if (typeName === "#" && targetType && targetType instanceof ObjectReferenceType) {
      const clas = input.scope.findClassDefinition(targetType.getIdentifierName());
      if (clas) {
        const tid = new TypedIdentifier(typeToken, input.filename, targetType);
        input.scope.addReference(typeToken, tid, ReferenceType.InferredType, input.filename);

        input.scope.addReference(typeToken, clas, ReferenceType.ConstructorReference, input.filename,
                                 {ooName: clas.getName()});
      } else {
        const intf = input.scope.findInterfaceDefinition(targetType.getIdentifierName());
        if (intf) {
          const message = intf.getName() + " is an interface, cannot be instantiated";
          input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
          return VoidType.get(CheckSyntaxKey);
        }
      }
      ret = targetType;

      if (clas?.isAbstract() === true) {
        const message = clas.getName() + " is abstract, cannot be instantiated";
        input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
        return VoidType.get(CheckSyntaxKey);
      }
      if (clas) {
        const err = CreateObject.checkInstantiationAllowed(clas, input);
        if (err) {
          input.issues.push(syntaxIssue(input, node.getFirstToken(), err));
          return VoidType.get(CheckSyntaxKey);
        }
      }
    } else if (typeName === "#" && targetType instanceof DataReference && targetType.getType() instanceof DataType
        && node.findDirectExpression(Expressions.ValueBase) === undefined) {
      // the operand behind BASE gives a type, "dref = NEW #( BASE row comp = 1 )"
      const message = "NewObject, REF TO data gives no type for #";
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return VoidType.get(CheckSyntaxKey);
    } else if (typeName === "#" && targetType) {
      const tid = new TypedIdentifier(typeToken, input.filename, targetType);
      input.scope.addReference(typeToken, tid, ReferenceType.InferredType, input.filename);
      ret = targetType;
    } else if (typeName === "#") {
      throw new AssertError("NewObject, todo, infer type");
    }

    if (ret === undefined) {
      const objDefinition = input.scope.findObjectDefinition(typeName);
      if (objDefinition) {
        const objref = new ObjectReferenceType(objDefinition);
        const tid = new TypedIdentifier(typeToken, input.filename, objref);
        input.scope.addReference(typeToken, tid, ReferenceType.InferredType, input.filename);

        input.scope.addReference(typeToken, objDefinition, ReferenceType.ObjectOrientedReference, input.filename);
        input.scope.addReference(typeToken, objDefinition, ReferenceType.ConstructorReference, input.filename,
                                 {ooName: objDefinition.getName()});
        const clas = input.scope.findClassDefinition(objref.getIdentifierName());
        if (clas?.isAbstract() === true) {
          const message = clas.getName() + " is abstract, cannot be instantiated";
          input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
          return VoidType.get(CheckSyntaxKey);
        }
        if (clas) {
          const err = CreateObject.checkInstantiationAllowed(clas, input);
          if (err) {
            input.issues.push(syntaxIssue(input, node.getFirstToken(), err));
            return VoidType.get(CheckSyntaxKey);
          }
        }
        ret = objref;
      }
    }

    if (ret === undefined) {
      const basic = new BasicTypes(input);
      const type = basic.resolveTypeName(typeExpr);
      if (type instanceof UnknownType) {
        ret = type;
      } else if (type && !(type instanceof VoidType)) {
        ret = new DataReference(type);
      } else if (type instanceof VoidType) {
        ret = type;
      } else {
        const message = "Type \"" + typeName + "\" not found in scope, NewObject";
        input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
        return VoidType.get(CheckSyntaxKey);
      }
    }

    this.content(node, ret, input);

    if (ret instanceof UnknownType && input.scope.getDDIC().inErrorNamespace(typeName) === true) {
      const message = "Class or type \"" + typeName + "\" not found";
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return VoidType.get(CheckSyntaxKey);
    }

    return ret;
  }

  /** NEW takes a single value or named parameters, or the components and rows VALUE takes, all optionally after LET */
  private static content(node: ExpressionNode, type: AbstractType, input: SyntaxInput) {
    const isBody = node.findDirectExpression(Expressions.FieldAssignment) !== undefined
      || node.findDirectExpression(Expressions.ValueBodyLine) !== undefined;
    if (isBody && type instanceof ObjectReferenceType) {
      const message = "NewObject, constructor parameters expected, " + type.getIdentifier().getName();
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return;
    } else if (isBody) {
      ValueBody.runSyntax(node, input, type instanceof DataReference ? type.getType() : type);
      return;
    }

    if (!(type instanceof ObjectReferenceType) && this.duplicateComponent(node, input)) {
      return;
    }

    const letScoped = Let.runSyntax(node.findDirectExpression(Expressions.Let), input);
    if (type instanceof ObjectReferenceType) {
      this.parameters(node, type, input);
    } else if (type instanceof DataReference) {
      this.dataContent(node, type.getType(), input);
    } else {
      const sources = [...node.findDirectExpressions(Expressions.Source)];
      for (const p of node.findDirectExpression(Expressions.ParameterListS)?.findDirectExpressions(Expressions.ParameterS) || []) {
        sources.push(...p.findDirectExpressions(Expressions.Source));
      }
      for (const s of sources) {
        Source.runSyntax(s, input, type);
      }
    }
    if (letScoped === true) {
      input.scope.pop(node.getLastToken().getEnd());
    }
  }

  /** components of a data type parse as named parameters, "NEW ty( f = 1 f = 2 )" gives a component twice */
  private static duplicateComponent(node: ExpressionNode, input: SyntaxInput): boolean {
    const names = new Set<string>();
    for (const p of node.findDirectExpression(Expressions.ParameterListS)?.findDirectExpressions(Expressions.ParameterS) || []) {
      const name = p.findDirectExpression(Expressions.ParameterName)?.concatTokens().toUpperCase();
      if (name && names.has(name)) {
        const message = "Duplicate field assignment";
        input.issues.push(syntaxIssue(input, p.getFirstToken(), message));
        return true;
      }
      if (name) {
        names.add(name);
      }
    }
    return false;
  }

  /** a single value or components of a data type, each source infers from the type of what it fills */
  private static dataContent(node: ExpressionNode, type: AbstractType, input: SyntaxInput) {
    const source = node.findDirectExpression(Expressions.Source);
    const parameters = node.findDirectExpression(Expressions.ParameterListS);
    if (source === undefined && parameters === undefined && node.findDirectExpression(Expressions.Let)) {
      // only a constructor can do without anything after LET
      const message = "NewObject, value expected after LET";
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return;
    }

    if (source) {
      // one row "( val )" of a table parses as a single Source too
      const row = type instanceof TableType ? parenthesized(source) : undefined;
      if (row && type instanceof TableType) {
        const sourceType = Source.runSyntax(row, input, type.getRowType());
        ValueBody.checkRow(row, sourceType, type.getRowType(), type, input);
      } else {
        Source.runSyntax(source, input, type);
      }
    }

    for (const p of parameters?.findDirectExpressions(Expressions.ParameterS) || []) {
      const name = p.findDirectExpression(Expressions.ParameterName)?.concatTokens();
      const component = type instanceof StructureType && name ? type.getComponentByName(name) : undefined;
      Source.runSyntax(p.findDirectExpression(Expressions.Source), input, component ?? type);
    }
  }

  private static parameters(node: ExpressionNode, obj: ObjectReferenceType, input: SyntaxInput) {
    const name = obj.getIdentifier().getName();
    const def = input.scope.findObjectDefinition(name);
    const helper = new ObjectOriented(input.scope);
    // eslint-disable-next-line prefer-const
    let {method} = helper.searchMethodName(def, "CONSTRUCTOR");
    const requiredParameters = method?.getParameters().getRequiredParameters() || [];

    const source = node.findDirectExpression(Expressions.Source);
    const parameters = node.findDirectExpression(Expressions.ParameterListS);
    if (source) {
      // single unnamed parameter
      const parameter = this.defaultImporting(method);
      const type = parameter?.getType();
      if (type === undefined || method === undefined) {
        const message = "NewObject, no default importing parameter found for constructor, " + name;
        input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
        return;
      }
      const sourceType = Source.runSyntax(source, input, type);
      if (isSourceCompatible(source, sourceType, type, input) === false) {
        const message = `NEW parameter type not compatible`;
        input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
        return;
      } else if (new TypeUtils(input.scope).checkReferenceCompatible(source, sourceType, parameter, method, input)) {
        return;
      }
    } else if (parameters) {
      // parameters with names
      if (method === undefined) {
        const message = "NewObject, no parameters for constructor found, " + name;
        input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
        return;
      }
      new MethodParameters().checkExporting(parameters, input, method);
    } else if (requiredParameters.length > 0) {
      const message = `constructor parameter "${requiredParameters[0].getName()}" must be supplied, ` + name;
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return;
    }
  }

  private static defaultImporting(method: IMethodDefinition | undefined): TypedIdentifier | undefined {
    let parameter: TypedIdentifier | undefined = undefined;
    if (method === undefined) {
      return undefined;
    }
    const name = method.getParameters().getDefaultImporting();
    for (const i of method.getParameters().getImporting()) {
      if (i.getName().toUpperCase() === name) {
        parameter = i;
      }
    }
    return parameter;
  }

}