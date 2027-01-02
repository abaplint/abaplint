import {ExpressionNode} from "../../nodes";
import {ObjectReferenceType, VoidType, DataReference, DataType, UnknownType, StructureType, TableType, AnyType, TableAccessType} from "../../types/basic";
import {Let} from "./let";
import {ValueBody} from "./value_body";
import {parenthesized} from "../_parenthesized_operand";
import {hasOwnType} from "../_in_operand";
import * as Expressions from "../../2_statements/expressions";
import {AbstractType} from "../../types/basic/_abstract_type";
import {AbstractToken} from "../../1_lexer/tokens/abstract_token";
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
import {removeEscape} from "../../4_file_information/_identifier";

export class NewObject {
  public static runSyntax(node: ExpressionNode, input: SyntaxInput, targetType: AbstractType | undefined): AbstractType {
    let ret: AbstractType | undefined = undefined;

    const typeExpr = node.findDirectExpression(Expressions.TypeNameOrInfer);
    const typeToken = typeExpr?.getFirstToken();
    if (typeToken === undefined) {
      throw new Error("NewObject, child TypeNameOrInfer not found");
    }
    const typeName = typeExpr && removeEscape(typeExpr.concatTokens());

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
    } else if (typeName === "#"
        && node.findDirectExpression(Expressions.ValueBase) !== undefined
        && this.givesNoType(targetType)) {
      return this.fromBase(node, typeToken, input);
    } else if (typeName === "#" && targetType instanceof DataReference && targetType.getType() instanceof DataType) {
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

  /** "NEW #( ... )" as the first result of COND #( ) or SWITCH #( ), as the operand of REF or EXACT #( ), or as a statement
   * needs a type from the target, the operand behind BASE is not enough. Returns true if reported */
  public static reportWithoutTarget(source: ExpressionNode | undefined, targetType: AbstractType | undefined,
                                    input: SyntaxInput): boolean {
    const chain = source?.get() instanceof Expressions.Source && source.getChildren().length === 1
      ? source.findDirectExpression(Expressions.MethodCallChain) : source;
    const neww = chain?.getChildren().length === 1 ? chain.findDirectExpression(Expressions.NewObject) : undefined;
    if (neww === undefined || neww.findDirectExpression(Expressions.TypeNameOrInfer)?.concatTokens() !== "#") {
      return false;
    }
    const hasBase = neww.findDirectExpression(Expressions.ValueBase) !== undefined;
    const generic = targetType instanceof AnyType || targetType instanceof DataType;
    if (targetType !== undefined && !(hasBase && generic)) {
      return false;
    }
    const message = "NewObject, no type for #, a target with a type is needed";
    input.issues.push(syntaxIssue(input, neww.getFirstToken(), message));
    return true;
  }

  /** without a target, and for REF TO data and a generic parameter, only the operand behind BASE can give a type */
  private static givesNoType(targetType: AbstractType | undefined): boolean {
    return targetType === undefined
      || targetType instanceof AnyType
      || targetType instanceof DataType
      || (targetType instanceof DataReference && targetType.getType() instanceof DataType);
  }

  /** "NEW #( BASE row comp = 1 )" and "NEW #( BASE itab ( 1 ) )", a reference to the type of the operand behind BASE */
  private static fromBase(node: ExpressionNode, typeToken: AbstractToken, input: SyntaxInput): AbstractType {
    const base = node.findDirectExpression(Expressions.ValueBase)?.findDirectExpression(Expressions.Source);
    if (node.findDirectExpression(Expressions.Let) !== undefined || hasOwnType(base) === false) {
      const message = "NewObject, no type for #, BASE behind LET or with another #";
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return VoidType.get(CheckSyntaxKey);
    }

    let type = Source.runSyntax(base, input) ?? new UnknownType("NewObject, BASE");
    if (type instanceof TableType && type.isWithHeader()) {
      // the name stands for the header line, "itab[]" for the table
      type = type.getRowType();
    }

    const open = type instanceof VoidType || type instanceof UnknownType;
    if (open === false && this.isGenericBase(type)) {
      const message = "NewObject, no type for #, the operand behind BASE is generic";
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return VoidType.get(CheckSyntaxKey);
    }
    const hasRows = node.findDirectExpression(Expressions.ValueBodyLine) !== undefined;
    if (open === false && !(hasRows ? type instanceof TableType : type instanceof StructureType)) {
      const message = "NewObject, the operand behind BASE is not " + (hasRows ? "an internal table" : "a structure");
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return VoidType.get(CheckSyntaxKey);
    }

    const ret = open ? type : new DataReference(type);
    const tid = new TypedIdentifier(typeToken, input.filename, ret);
    input.scope.addReference(typeToken, tid, ReferenceType.InferredType, input.filename);
    ValueBody.runSyntax(node, input, type, true);
    return ret;
  }

  /** a variable of a standard table type without a key gets the default key, so that is not reported */
  private static isGenericBase(type: AbstractType): boolean {
    if (type instanceof TableType) {
      const access = type.getAccessType();
      return access === TableAccessType.any || access === TableAccessType.index || type.getRowType().isGeneric();
    }
    return type.isGeneric();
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
      const name = removeEscape(p.findDirectExpression(Expressions.ParameterName)?.concatTokens() ?? "").toUpperCase();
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
      const name = removeEscape(p.findDirectExpression(Expressions.ParameterName)?.concatTokens() ?? "");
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
      const sourceType = Source.runSyntax(source, {...input, actualParameter: source}, type);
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