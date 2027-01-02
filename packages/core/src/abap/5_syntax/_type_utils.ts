import {ClassDefinition, InterfaceDefinition} from "../types";
import {AnyType, CharacterType, CLikeType, CSequenceType, DataReference, DataType, DateType, DecFloat16Type, DecFloat34Type, DecFloatType, FloatingPointType, FloatType, GenericObjectReferenceType, HexType, Integer8Type, IntegerType, NumericGenericType, NumericType, ObjectReferenceType, PackedType, PGenericType, SimpleType, StringType, StructureType, TableType, TimeType, UnknownType, UTCLongType, VoidType, XGenericType, XSequenceType, XStringType} from "../types/basic";
import {ITableKey, TableAccessType, TableKeyType} from "../types/basic/table_type";
import {EnumType} from "../types/basic/enum_type";
import {AbstractType} from "../types/basic/_abstract_type";
import {CGenericType} from "../types/basic/cgeneric_type";
import {CurrentScope} from "./_current_scope";
import * as Expressions from "../2_statements/expressions";
import {ExpressionNode, TokenNode, TokenNodeRegex} from "../nodes";
import {StringToken} from "../1_lexer/tokens";
import {NGenericType} from "../types/basic/ngeneric_type";
import {BuiltIn, BuiltInMethod} from "./_builtin";
import {characterLikeLength, characterStartLength, columns} from "./_character_start";
import {fragmentViewCovers, fragmentViewsMatch} from "./_fragment_view";
import {IMethodDefinition} from "../types/_method_definition";
import {IdentifierMeta, TypedIdentifier} from "../types/_typed_identifier";
import {SyntaxInput, syntaxIssue} from "./_syntax_input";
import {superClassChain} from "./_super_classes";
import {parenthesized, withoutParentheses} from "./_parenthesized_operand";
import {booleanFunction} from "./_boolean_function";
import {removeEscape} from "../4_file_information/_identifier";

// todo: refactor to static? for performance
export class TypeUtils {
  // scope is needed to determine class hieraracy for typing
  private readonly scope: CurrentScope;

  public constructor(scope: CurrentScope) {
    this.scope = scope;
  }

  /** f, decfloat16, decfloat34 and the floating point types of the dictionary, not the generic decfloat */
  public static isFloatingPoint(type: AbstractType | undefined): boolean {
    return type instanceof FloatType
      || type instanceof FloatingPointType
      || type instanceof DecFloat16Type
      || type instanceof DecFloat34Type;
  }

  /** a data or object reference */
  public static isReference(type: AbstractType | undefined): boolean {
    return type instanceof DataReference
      || type instanceof ObjectReferenceType
      || type instanceof GenericObjectReferenceType;
  }

  /** a deep type: a string, an xstring, a table, a reference, or a structure with one of these */
  public static isDeep(type: AbstractType | undefined): boolean {
    if (type instanceof StructureType) {
      return type.getComponents().some(c => TypeUtils.isDeep(c.type));
    }
    return type instanceof StringType
      || type instanceof XStringType
      || type instanceof TableType
      || TypeUtils.isReference(type);
  }

  /** two internal tables whose line types are structures, at least one of them deep, with fragment views that
   *  differ: a deep structure converts only into a structure with the same fragment view, the conversion by
   *  fragments that lets a flat line go into a longer one does not apply. False whenever this cannot be decided */
  public static isDeepLineMismatch(source: AbstractType | undefined, target: AbstractType | undefined): boolean {
    if (!(source instanceof TableType) || !(target instanceof TableType)
        || source.isWithHeader() || target.isWithHeader()) {
      return false;
    }
    const sourceRow = source.getRowType();
    const targetRow = target.getRowType();
    if (!(sourceRow instanceof StructureType) || !(targetRow instanceof StructureType)
        || sourceRow.containsVoid() || targetRow.containsVoid()
        || (TypeUtils.isDeep(sourceRow) === false && TypeUtils.isDeep(targetRow) === false)) {
      return false;
    }
    const sourceView = TypeUtils.fragmentView(sourceRow);
    const targetView = TypeUtils.fragmentView(targetRow);
    if (sourceView === undefined || targetView === undefined) {
      return false;
    }
    return sourceView.join("|") !== targetView.join("|");
  }

  /** the fragments of a structure: adjacent character-like components (c, n, d, t) form one fragment, adjacent
   *  byte-like ones (x) another, every other component is a fragment of its own. Undefined for a type it cannot
   *  place, like a generic or an enumerated one */
  private static fragmentView(structure: StructureType): string[] | undefined {
    const view: string[] = [];
    let open: {kind: string, length: number} | undefined = undefined;
    const close = () => {
      if (open !== undefined) {
        view.push(open.kind + open.length);
        open = undefined;
      }
    };
    const add = (type: AbstractType): boolean => {
      let kind: string | undefined = undefined;
      let length = 0;
      if (type instanceof CharacterType || type instanceof NumericType) {
        kind = "C";
        length = type.getLength();
      } else if (type instanceof DateType) {
        kind = "C";
        length = 8;
      } else if (type instanceof TimeType) {
        kind = "C";
        length = 6;
      } else if (type instanceof HexType) {
        kind = "X";
        length = type.getLength();
      }
      if (kind !== undefined) {
        if (open !== undefined && open.kind !== kind) {
          close();
        }
        open = open ?? {kind, length: 0};
        open.length += length;
        return true;
      }

      if (type instanceof StructureType) {
        for (const c of columns(type)) {
          if (add(c.type) === false) {
            return false;
          }
        }
        return true;
      }

      let single: string | undefined = undefined;
      if (type instanceof IntegerType) {
        single = "I";
      } else if (type instanceof Integer8Type) {
        single = "INT8";
      } else if (type instanceof PackedType) {
        single = "P" + type.getLength() + "." + type.getDecimals();
      } else if (type instanceof FloatType) {
        single = "F";
      } else if (type instanceof DecFloat16Type) {
        single = "DECFLOAT16";
      } else if (type instanceof DecFloat34Type) {
        single = "DECFLOAT34";
      } else if (type instanceof StringType) {
        single = "STRING";
      } else if (type instanceof XStringType) {
        single = "XSTRING";
      } else if (type instanceof TableType) {
        single = "TABLE";
      } else if (TypeUtils.isReference(type)) {
        single = "REF";
      }
      if (single === undefined) {
        return false;
      }
      close();
      view.push(single);
      return true;
    };

    if (add(structure) === false) {
      return undefined;
    }
    close();
    return view;
  }

  /** a complete numeric type: i, int8, p and the floating point types, not a generic one like numeric or decfloat */
  public static isNumeric(type: AbstractType | undefined): boolean {
    return type instanceof IntegerType
      || type instanceof Integer8Type
      || type instanceof PackedType
      || TypeUtils.isFloatingPoint(type);
  }

  /** false for two elementary types which cannot be compared with each other: a date and a time, and a time stamp
   * of type utclong with anything but another one or a text of type c or string */
  public hasComparisonType(type1: AbstractType | undefined, type2: AbstractType | undefined): boolean {
    if ((type1 instanceof DateType && type2 instanceof TimeType)
        || (type1 instanceof TimeType && type2 instanceof DateType)) {
      return false;
    }
    const other = type1 instanceof UTCLongType ? type2 : type2 instanceof UTCLongType ? type1 : undefined;
    return !(TypeUtils.isNumeric(other)
      || other instanceof DecFloatType
      || (other instanceof NumericType && !(other instanceof NGenericType))
      || other instanceof HexType
      || other instanceof XStringType
      || other instanceof DateType
      || other instanceof TimeType);
  }

  public isCharLikeStrict(type: AbstractType | undefined): boolean {
    if (type === undefined) {
      return false;
    } else if (type instanceof StructureType) {
      for (const c of type.getComponents()) {
        if (this.isCharLikeStrict(c.type) === false) {
          return false;
        }
      }
      return true;
    } else if (type instanceof TableType && type.isWithHeader()) {
      return this.isCharLikeStrict(type.getRowType());
    } else if (type instanceof StringType
        || type instanceof AnyType
        || type instanceof DataType
        || type instanceof CharacterType
        || type instanceof SimpleType
        || type instanceof CGenericType
        || type instanceof CLikeType
        || type instanceof DateType
        || type instanceof CSequenceType
        || type instanceof NumericGenericType
        || type instanceof NumericType
        || type instanceof TimeType
        || type instanceof UnknownType
        || type instanceof VoidType) {
      return true;
    }
    return false;
  }

  public isCharLikeField(type: AbstractType | undefined): boolean {
    if (type instanceof StructureType
        || (type instanceof TableType && type.isWithHeader())) {
      return this.isCharLikeStrict(type);
    }
    return type instanceof CharacterType
      || type instanceof NumericType
      || type instanceof DateType
      || type instanceof TimeType
      || type instanceof CGenericType
      || type instanceof CLikeType
      || type instanceof AnyType
      || type instanceof UnknownType
      || type instanceof VoidType;
  }

  /** can the type be an operand of CO, CS, CP and the other comparison operators for character-like operands */
  public isCharLikeForCompare(type: AbstractType | undefined): boolean {
    if (type instanceof TableType && type.isWithHeader()) {
      return this.isCharLikeForCompare(type.getRowType());
    } else if (type instanceof StructureType) {
      return this.isFlatCharLike(type);
    }
    return type === undefined
      || type instanceof StringType
      || type instanceof SimpleType
      || type instanceof CLikeType
      || type instanceof CSequenceType
      || type instanceof DataType
      || this.isCharLikeField(type);
  }

  // a structure is character-like only when all its components are, down to the last substructure, a string
  // component makes it deep
  public isFlatCharLike(type: AbstractType): boolean {
    if (type instanceof StructureType) {
      return type.getComponents().every(c => this.isFlatCharLike(c.type));
    }
    return !(type instanceof StringType) && this.isCharLikeStrict(type);
  }

  /** can the type be an operand of BYTE-CO, O and the other comparison operators for byte-like operands, a structure
   * cannot, also not with byte-like components only */
  public isByteLikeForCompare(type: AbstractType | undefined): boolean {
    if (type instanceof TableType && type.isWithHeader()) {
      return this.isByteLikeForCompare(type.getRowType());
    }
    return type === undefined
      || type instanceof HexType
      || type instanceof XStringType
      || type instanceof XGenericType
      || type instanceof XSequenceType
      || type instanceof AnyType
      || type instanceof DataType
      || type instanceof VoidType
      || type instanceof UnknownType;
  }

  /** can the type be the operand of BIT-NOT or the argument of xstrlen( ), the actual type behind "any", "data" and
   * "simple" is only known at runtime */
  public isByteLikeOperand(type: AbstractType | undefined): boolean {
    const field = TypeUtils.withoutHeader(type);
    return field instanceof SimpleType || this.isByteLikeForCompare(field);
  }

  /** the type of the header line for a table with one, otherwise the type itself */
  public static withoutHeader(type: AbstractType | undefined): AbstractType | undefined {
    return type instanceof TableType && type.isWithHeader() ? type.getRowType() : type;
  }

  /** an elementary operand of a comparison, also a header line or a flat character-like structure, but no other
   * structure, no internal table and no reference */
  public isElementaryForCompare(type: AbstractType | undefined): boolean {
    const field = TypeUtils.withoutHeader(type);
    if (field instanceof StructureType) {
      return this.isFlatCharLike(field);
    }
    return !(field instanceof TableType) && TypeUtils.isReference(field) === false;
  }

  public isCharLike(type: AbstractType | undefined): boolean {
    if (type === undefined) {
      return false;
    } else if (type instanceof TableType && type.isWithHeader()) {
      return this.isCharLike(type.getRowType());
    } else if (type instanceof StructureType) {
      for (const c of type.getComponents()) {
        if (this.isCharLike(c.type) === false) {
          return false;
        }
      }
      return true;
    } else if (TypeUtils.isNumeric(type)
        || type instanceof StringType
        || type instanceof CharacterType
        || type instanceof VoidType
        || type instanceof AnyType
        || type instanceof UnknownType
        || type instanceof NumericType
        || type instanceof SimpleType
        || type instanceof DecFloatType
        || type instanceof NumericGenericType
        || type instanceof CSequenceType
        || type instanceof CGenericType
        || type instanceof DateType
        || type instanceof DataType
        || type instanceof CLikeType
        || type instanceof PGenericType
        || type instanceof TimeType
        || type instanceof EnumType) {
      return true;
    }
    return false;
  }

  public isHexLike(type: AbstractType | undefined): boolean {
    if (type === undefined) {
      return false;
    } else if (type instanceof StructureType) {
      for (const c of type.getComponents()) {
        if (this.isHexLike(c.type) === false) {
          return false;
        }
      }
      return true;
    } else if (type instanceof TableType && type.isWithHeader()) {
      return this.isHexLike(type.getRowType());
    } else if (type instanceof XStringType
        || type instanceof HexType
        || type instanceof VoidType
        || type instanceof XGenericType
        || type instanceof XSequenceType
        || type instanceof AnyType
        || type instanceof UnknownType) {
      return true;
    }
    return false;
  }

  /** operand of a statement with IN BYTE MODE or IN CHARACTER MODE, the actual type behind "data" and "simple"
   * is only known at runtime */
  public isCharOrByteLike(type: AbstractType | undefined, byteMode: boolean): boolean {
    if (byteMode === false) {
      return this.isCharLikeStrict(type);
    }
    return this.isHexLike(type) || type instanceof DataType || type instanceof SimpleType;
  }

  /** a number literal beyond the range of i */
  public isPackedConstant(type: AbstractType | undefined): boolean {
    return type instanceof PackedType && type.getAbstractTypeData()?.derivedFromConstant === true;
  }

  public isOOAssignable(source: ObjectReferenceType, target: ObjectReferenceType): boolean {
    let sid = source.getIdentifier();
    let tid = target.getIdentifier();

    const tname = tid.getName().toUpperCase();
    const sname = sid.getName().toUpperCase();

    if (tname === sname) {
      return true;
    }
    if (!(sid instanceof ClassDefinition || sid instanceof InterfaceDefinition)) {
      const found = this.scope.findObjectDefinition(sid.getName());
      if (found) {
        sid = found;
      } else {
        return false;
      }
    }

    if (!(tid instanceof ClassDefinition || tid instanceof InterfaceDefinition)) {
      const found = this.scope.findObjectDefinition(tid.getName());
      if (found) {
        tid = found;
      } else {
        return false;
      }
    }

    if (sid instanceof ClassDefinition && tid instanceof ClassDefinition) {
      if (sname === tname) {
        return true;
      }
      const slist = this.listAllSupers(sid);
      if (slist.indexOf(tname) >= 0) {
        return true;
      }
    } else if (sid instanceof ClassDefinition && tid instanceof InterfaceDefinition) {
      if (sid.getImplementing().some(i => i.name === tname)) {
        return true;
      }
      const slist = this.listAllInterfaces(sid);
      if (slist.indexOf(tname) >= 0) {
        return true;
      }
    } else if (sid instanceof InterfaceDefinition && tid instanceof InterfaceDefinition) {
      if (sname === tname) {
        return true;
      }
      if (sid.getImplementing().some(i => i.name === tname)) {
        return true;
      }
      const slist = this.listAllInterfaces(sid);
      if (slist.indexOf(tname) >= 0) {
        return true;
      }
    }
    return false;
  }

  private listAllInterfaces(cdef: ClassDefinition | InterfaceDefinition): string[] {
    const ret = new Set<string>();
    const stack: string[] = [];

    // initialize
    cdef.getImplementing().forEach(i => stack.push(i.name));
    if (cdef instanceof ClassDefinition) {
      const supers = this.listAllSupers(cdef);
      for (const s of supers) {
        this.scope.findClassDefinition(s)?.getImplementing().forEach(i => stack.push(i.name));
      }
    }

    // main loop
    while (stack.length > 0) {
      const intf = stack.pop()!.toUpperCase();
      ret.add(intf);

      const idef = this.scope.findInterfaceDefinition(intf);
      idef?.getImplementing().forEach(i => stack.push(i.name));
    }

    return Array.from(ret.values());
  }

  private listAllSupers(cdef: ClassDefinition): string[] {
    return superClassChain(cdef, this.scope).supers.map(s => s.name);
  }

  public isConvable(source: AbstractType | undefined, target: AbstractType | undefined): boolean {

    // CONV gives the value of an enumerated constant in the base type, which can be any flat elementary type, eg. utclong
    if ((source instanceof EnumType && source.getBaseType() instanceof UTCLongType && target instanceof UTCLongType)
        || (target instanceof EnumType && target.getBaseType() instanceof UTCLongType && source instanceof UTCLongType)) {
      return true;
    }

    if (this.isReferenceConvable(source, target) === false) {
      return false;
    }

    if (source instanceof TableType && target instanceof TableType) {
      const sourceRow = source.getRowType();
      const targetRow = target.getRowType();
// table key conversion, eg DEFAULT to EMPTY
      return (TypeUtils.isReference(sourceRow) && TypeUtils.isReference(targetRow))
        || this.isAssignable(sourceRow, targetRow);
    } else if (TypeUtils.isConstructedType(source) && TypeUtils.isConstructedType(target) === false) {
      // isAssignable checks the other type only for a structure, table or reference as the target, and the result is the
      // same in both directions
      return this.isAssignable(target, source);
    } else if (source instanceof TableType && source.isWithHeader() && target instanceof SimpleType) {
      // the header line is the operand
      return this.isAssignable(source.getRowType(), target);
    }

    return this.isAssignable(source, target);
  }

  /** a structure, a reference, or an internal table without a header line */
  private static isConstructedType(type: AbstractType | undefined): boolean {
    return type instanceof StructureType
      || (type instanceof TableType && type.isWithHeader() === false)
      || TypeUtils.isReference(type);
  }

  /** references are converted as in an assignment, only an up cast is possible, also where they are the rows of internal
   * tables or components of structures. Returns false only for a known mismatch, true if there are no references */
  private isReferenceConvable(source: AbstractType | undefined, target: AbstractType | undefined): boolean {
    if (source instanceof StructureType && target instanceof StructureType) {
      const sourceColumns = columns(source);
      const targetColumns = columns(target);
      return sourceColumns.length !== targetColumns.length
        || sourceColumns.every((c, i) => this.isReferenceConvable(c.type, targetColumns[i].type));
    } else if ((source instanceof TableType && source.isWithHeader())
        || (target instanceof TableType && target.isWithHeader())) {
      return true;
    } else if (source instanceof TableType && target instanceof TableType) {
      return this.isReferenceConvable(source.getRowType(), target.getRowType());
    }

    if (TypeUtils.isReference(source) === false && TypeUtils.isReference(target) === false) {
      return true;
    } else if (TypeUtils.isReference(source) === false || TypeUtils.isReference(target) === false) {
      const other = TypeUtils.isReference(source) ? target : source;
      return !(TypeUtils.isConstructedType(other) || TypeUtils.isElementaryField(other));
    } else if (source instanceof DataReference || target instanceof DataReference) {
      return source instanceof DataReference
        && target instanceof DataReference
        && this.isDataReferenceCompatible(source, target);
    } else if (source instanceof ObjectReferenceType && target instanceof ObjectReferenceType) {
      return this.isOOAssignable(source, target);
    }
    // REF TO object takes every object reference, but does not fit a more specific one
    return target instanceof GenericObjectReferenceType;
  }

  public isCompareable(source1: AbstractType | undefined, source2: AbstractType | undefined,
                       node1: ExpressionNode, node2: ExpressionNode): boolean {
    if (source1 === undefined || source2 === undefined) {
      return true;
    }

    if (source1 instanceof HexType && this.isCalculated(node1) && source2 instanceof IntegerType) {
      return false;
    }
    if (source2 instanceof HexType && this.isCalculated(node2) && source1 instanceof IntegerType) {
      return false;
    }

    // a date compared with an arithmetic expression is reported by Compare, a date compared with
    // a function or method result of type i is compared like a date compared with a data object of type i
    return true;
  }

  private structureContainsString(structure: StructureType): boolean {
    for (const c of structure.getComponents()) {
      if (c.type instanceof StringType) {
        return true;
      }
    }
    return false;
  }

  private structureContainsVoid(structure: StructureType): boolean {
    for (const c of structure.getComponents()) {
      if (c.type instanceof VoidType) {
        return true;
      }
    }
    return false;
  }

  /** "s && t", the first operand can be more than one node, "xsdbool( a = b ) && t" or "ref->* && t" */
  private isConcatenation(node: ExpressionNode): boolean {
    return node.findDirectTokenByText("&&") !== undefined;
  }

  private isCalculated(node: ExpressionNode): boolean {

    if (node.getChildren().length === 4
        && node.getFirstChild() instanceof TokenNodeRegex
        && node.getFirstChild()?.concatTokens().toUpperCase() === "BOOLC") {
      return true;
    }

    if (this.isConcatenation(node)) {
      return true;
    }

    const calculated = node.findFirstExpression(Expressions.MethodCallChain) !== undefined
      || node.findFirstExpression(Expressions.StringTemplate) !== undefined
      || node.findFirstExpression(Expressions.ArithOperator) !== undefined;
    return calculated;
  }

  /** "( foo )", which is a calculation when it is passed to a numeric parameter, so foo only has to be convertible to a
   * number. A string or bit expression cannot be calculated with, "( a && b )", "( boolc( a = b ) )" or "( bit-set( 1 ) )" */
  private isParenthesizedOperand(node: ExpressionNode | undefined): boolean {
    if (node === undefined || parenthesized(node) === undefined) {
      return false;
    }
    const operand = withoutParentheses(node);
    const first = operand.getFirstChild();
    return operand.findDirectTokenByText("&&") === undefined
      && !(first instanceof TokenNode && ["BOOLC", "XSDBOOL", "BOOLX", "BIT"].includes(first.concatTokens().toUpperCase()));
  }

  private isSigned(node: ExpressionNode | undefined): boolean {
    const first = node?.get() instanceof Expressions.Source ? node.getFirstChild() : undefined;
    return first instanceof TokenNode && ["+", "-"].includes(first.concatTokens());
  }

  /** the source is only a call of a functional method, not a built-in function,
   * optionally followed by a component of the returned structure, like get( )-comp */
  private isFunctionalMethodResult(node: ExpressionNode): boolean {
    if (!(node.get() instanceof Expressions.Source)) {
      return false;
    }
    const sourceChildren = node.getChildren();
    if (sourceChildren.length === 3) {
      if (sourceChildren[1].concatTokens() !== "-"
          || !(sourceChildren[2].get() instanceof Expressions.ComponentChain)) {
        return false;
      }
    } else if (sourceChildren.length !== 1) {
      return false;
    }
    const chain = node.getFirstChild();
    if (!(chain instanceof ExpressionNode) || !(chain.get() instanceof Expressions.MethodCallChain)) {
      return false;
    }
    const children = chain.getChildren();
    const last = children[children.length - 1];
    if (!(last instanceof ExpressionNode) || !(last.get() instanceof Expressions.MethodCall)) {
      return false;
    }
    if (children.length === 1) {
      const name = last.findDirectExpression(Expressions.MethodName)?.concatTokens();
      if (name === undefined || BuiltIn.searchBuiltin(removeEscape(name).toUpperCase()) !== undefined) {
        return false;
      }
    }
    return true;
  }

  /** the result of a functional method passed to a formal parameter: the result is expected to be of
   * the same kind as the parameter, numeric types mix, c, n and x only into the same or a longer length.
   * Returns false for a known mismatch of elementary types, true otherwise */
  private isFunctionalResultAssignable(source: AbstractType | undefined, target: AbstractType | undefined): boolean {
    let kind: string;
    if (TypeUtils.isNumeric(source)) {
      kind = "number";
    } else if (source instanceof CharacterType) {
      kind = "c";
    } else if (source instanceof NumericType && !(source instanceof NGenericType)) {
      kind = "n";
    } else if (source instanceof HexType) {
      kind = "x";
    } else if (source instanceof StringType) {
      kind = "string";
    } else if (source instanceof XStringType) {
      kind = "xstring";
    } else if (source instanceof DateType) {
      kind = "d";
    } else if (source instanceof TimeType) {
      kind = "t";
    } else if (source instanceof UTCLongType) {
      kind = "utclong";
    } else {
      return true;
    }

    if (TypeUtils.isNumeric(target) || target instanceof NumericGenericType || target instanceof PGenericType) {
      return kind === "number";
    } else if (target instanceof CharacterType) {
      return source instanceof CharacterType && source.getLength() <= target.getLength();
    } else if (target instanceof NGenericType) {
      return kind === "n";
    } else if (target instanceof NumericType) {
      return source instanceof NumericType && source.getLength() <= target.getLength();
    } else if (target instanceof HexType) {
      return source instanceof HexType && source.getLength() <= target.getLength();
    } else if (target instanceof StringType) {
      return kind === "c" || kind === "string";
    } else if (target instanceof XStringType) {
      return kind === "x" || kind === "xstring";
    } else if (target instanceof DateType) {
      return kind === "d";
    } else if (target instanceof TimeType) {
      return kind === "t";
    } else if (target instanceof UTCLongType) {
      return kind === "utclong";
    } else if (target instanceof CGenericType) {
      return kind === "c";
    } else if (target instanceof XGenericType) {
      return kind === "x";
    } else if (target instanceof CSequenceType) {
      return kind === "c" || kind === "string";
    } else if (target instanceof XSequenceType) {
      return kind === "x" || kind === "xstring";
    } else if (target instanceof CLikeType) {
      return kind !== "number" && kind !== "x" && kind !== "xstring" && kind !== "utclong";
    } else if (target instanceof StructureType) {
      // also not a flat character-like one
      return target.containsVoid() || target.containsUnknown();
    }
    return true;
  }

  // a text or string literal is only assignable to an xstring or xsequence parameter if its
  // content is hexadecimal: one or more of 0-9 and A-F, upper case, nothing else, or ``
  private isHexConstant(node: ExpressionNode | undefined): boolean {
    const constant = node?.concatTokens();
    if (constant === undefined) {
      return true;
    }
    if ((constant.startsWith("'") && constant.endsWith("'"))
        || (constant.startsWith("`") && constant.endsWith("`"))) {
      const value = constant.substring(1, constant.length - 1);
      // an empty string literal is an empty byte string, while '' is a text field of one blank
      return /^[0-9A-F]+$/.test(value) || constant === "``";
    }
    return true;
  }

  /** a literal passed to the generic type p is converted: a number literal always fits, a text or string literal
   * has to hold a number: blank, or up to 31 digits with an optional decimal point and a leading or trailing sign */
  private isPackedLiteral(source: AbstractType | undefined, node: ExpressionNode | undefined): boolean {
    if (source?.getAbstractTypeData()?.derivedFromConstant !== true) {
      return false;
    } else if (source instanceof IntegerType) {
      return true;
    } else if (!(source instanceof CharacterType || source instanceof StringType)) {
      return false;
    } else if (node === undefined || node.concatTokens().toUpperCase() === "SPACE") {
      return true;
    }

    let value = "";
    for (const token of node.getAllTokens()) {
      const str = token.getStr();
      if (token instanceof StringToken) {
        value += str.substring(1, str.length - 1);
      } else if (str !== "&") {
        // not a plain literal, for example a text symbol, "'1'(001)"
        return false;
      }
    }
    const number = value.replace(/^ *[+-]|[+-] *$/, "").trim();
    return value.trim() === "" || /^(\d{1,31}(\.\d*)?|\.\d+)$/.test(number);
  }

  public isAssignableNew(source: AbstractType | undefined,
                         target: AbstractType | undefined,
                         node: ExpressionNode | undefined): boolean {
    const calculated = node?.findFirstExpression(Expressions.ArithOperator) !== undefined;

    if (calculated && source instanceof HexType && target instanceof IntegerType) {
      return false;
    }

    return this.isAssignable(source, target);
  }

  public isAssignableStrict(source: AbstractType | undefined,
                            target: AbstractType | undefined,
                            node?: ExpressionNode,
                            builtin = false): boolean {
    if (builtin === false && this.isParenthesizedOperand(node)
        && (TypeUtils.isNumeric(target) || target instanceof NumericGenericType
          || target instanceof PGenericType || target instanceof DecFloatType)) {
      return !(source instanceof EnumType) && this.isConvertibleToNumber(source);
    }

    // the result of xsdbool( ) has the type c LENGTH 1, but unlike a field of that type it is converted to a string or a
    // character parameter of another length. The generic type n does not give a type it can be converted to
    if (builtin === false && booleanFunction(node) === "XSDBOOL") {
      if (target instanceof StringType || target instanceof CharacterType) {
        return true;
      } else if (target instanceof NGenericType) {
        return false;
      }
    }

    const calculated = node ? this.isCalculated(node) : false;
    if (calculated && source instanceof StringType
        && (target instanceof XStringType || target instanceof XSequenceType)) {
      return false;
    }

    if (calculated && source instanceof IntegerType && target instanceof DateType) {
      return false;
    }

    // the string is converted to an elementary type only, not to a structure, also not to a flat character-like one
    if (node !== undefined && this.isConcatenation(node)
        && target instanceof StructureType && target.containsVoid() === false) {
      return false;
    }

    if (target instanceof NumericType
        && (source instanceof CharacterType || source instanceof StringType)
        && source.getAbstractTypeData()?.derivedFromConstant === true) {
      const constant = node?.concatTokens();
      if (constant !== undefined
          && ((constant.startsWith("'") && constant.endsWith("'"))
            || (constant.startsWith("`") && constant.endsWith("`")))
          && /^\d*$/.test(constant.substring(1, constant.length - 1)) === false) {
        return false;
      }
    }

    const functionalResult = node !== undefined && builtin === false && this.isFunctionalMethodResult(node);
    if (functionalResult && this.isFunctionalResultAssignable(source, target) === false) {
      return false;
    }

    // a structure, table or reference returned by a functional method follows the same rule as a variable
    const strictResult = functionalResult && (source instanceof StructureType
      || source instanceof TableType
      || TypeUtils.isReference(source));
    if (calculated && strictResult === false) {
      return this.isAssignable(source, target);
    }

    // a number literal of type p fits a packed parameter of any length without decimals
    if (this.isPackedConstant(source)) {
      if (target instanceof PackedType) {
        return target.getDecimals() === 0;
      } else if (target instanceof StringType
          || target instanceof DateType
          || target instanceof CharacterType
          || target instanceof CGenericType
          || target instanceof CSequenceType
          || target instanceof XStringType
          || target instanceof XGenericType
          || (target instanceof StructureType && target.containsVoid() === false)) {
        return false;
      }
    }

    // an elementary text field is not compatible with a structure, also not with a flat character-like one
    if (target instanceof StructureType
        && target.containsVoid() === false
        && (source instanceof CharacterType || source instanceof StringType || source instanceof NumericType)) {
      return false;
    }

    if (target instanceof CLikeType) {
      return this.isCharLikeStrict(source);
    }

    // csequence is text-like, c and string only: d, t, n and a flat structure are character-like (clike),
    // but a system refuses them for a csequence formal
    if (target instanceof CSequenceType
        && (source instanceof DateType
          || source instanceof TimeType
          || source instanceof NumericType
          || (source instanceof StructureType && source.containsVoid() === false))) {
      return false;
    }

    if (target instanceof PGenericType) {
      return source instanceof PackedType
        || source instanceof PGenericType
        || source instanceof VoidType
        || source instanceof AnyType
        || source instanceof DataType
        || source instanceof UnknownType
        || this.isPackedLiteral(source, node);
    }

    if (source instanceof CGenericType && target instanceof StringType) {
      return false;
    } else if (source instanceof CharacterType) {
      if (target instanceof CharacterType) {
        if (source.getAbstractTypeData()?.derivedFromConstant === true) {
          return source.getLength() <= target.getLength();
        }
        return source.getLength() === target.getLength();
      } else if (target instanceof IntegerType) {
        if (source.getAbstractTypeData()?.derivedFromConstant === true) {
          return true;
        }
        return false;
      } else if (target instanceof XStringType) {
        if (source.getAbstractTypeData()?.derivedFromConstant === true) {
          return this.isHexConstant(node);
        }
        return false;
      } else if (target instanceof XSequenceType) {
        if (source.getAbstractTypeData()?.derivedFromConstant === true) {
          return this.isHexConstant(node);
        }
        return true;
      } else if (target instanceof StringType) {
        if (source.getAbstractTypeData()?.derivedFromConstant === true) {
          return true;
        }
        return false;
      }
    } else if (source instanceof HexType) {
      if (target instanceof HexType) {
        if (source.getAbstractTypeData()?.derivedFromConstant === true) {
          return source.getLength() <= target.getLength();
        }
        return source.getLength() === target.getLength();
      } else if (target instanceof XStringType) {
        return false;
      } else if (target instanceof IntegerType || target instanceof Integer8Type) {
        if (source.getAbstractTypeData()?.derivedFromConstant === true) {
          return true;
        }
        return false;
      }
    } else if (source instanceof DateType || source instanceof TimeType || source instanceof NumericType) {
      if (target instanceof CharacterType || target instanceof StringType) {
        return false;
      }
    } else if (source instanceof StringType) {
      if (target instanceof StructureType && this.structureContainsString(target)) {
        return false;
      } else if (target instanceof CharacterType) {
        if (source.getAbstractTypeData()?.derivedFromConstant === true) {
          return true;
        }
        return false;
      } else if (target instanceof IntegerType) {
        if (source.getAbstractTypeData()?.derivedFromConstant === true) {
          return true;
        }
        return false;
      } else if (target instanceof CGenericType
          || target instanceof GenericObjectReferenceType) {
        return false;
      } else if (target instanceof XSequenceType || target instanceof XStringType) {
        if (source.getAbstractTypeData()?.derivedFromConstant === true) {
          return this.isHexConstant(node);
        }
        return false;
      } else if (target instanceof TableType
          || target instanceof DataReference
          || target instanceof ObjectReferenceType) {
        return false;
      }
      return true;
    } else if (source instanceof StructureType) {
      if (target instanceof StructureType) {
        const sourceComponents = source.getComponents();
        const targetComponents = target.getComponents();
        if (sourceComponents.length !== targetComponents.length) {
          return false;
        }
        for (let i = 0; i < sourceComponents.length; i++) {
          if (this.isAssignableStrict(sourceComponents[i].type, targetComponents[i].type) === false) {
            return false;
          }
        }
        return true;
      } else if (target instanceof SimpleType) {
        return this.isCharLikeStrict(source);
      } else if (target instanceof CLikeType) {
        return this.isCharLikeStrict(source);
      } else if (target instanceof VoidType
          || target instanceof AnyType
          || target instanceof DataType
          || target instanceof UnknownType) {
        return true;
      }
      return false;
    } else if (source instanceof Integer8Type) {
      if (target instanceof IntegerType
          || target instanceof StringType
          || target instanceof FloatType) {
        return false;
      }
    } else if (source instanceof IntegerType) {
      if (target instanceof StringType
          || target instanceof DateType
          || target instanceof CharacterType) {
        return false;
      } else if (target instanceof Integer8Type || target instanceof PackedType) {
        if (source.getAbstractTypeData()?.derivedFromConstant === true) {
          return true;
        }
        return false;
      }
    } else if (source instanceof PackedType && target instanceof PackedType) {
      // with a sign, "- foo", the value is calculated, and converted into any packed type
      return this.isSigned(node)
        || (source.getLength() === target.getLength() && source.getDecimals() === target.getDecimals());
    } else if (source instanceof FloatType) {
      if (target instanceof IntegerType) {
        return false;
      }
    } else if (source instanceof GenericObjectReferenceType) {
      if (target instanceof ObjectReferenceType
          || target instanceof StringType
          || target instanceof CharacterType
          || target instanceof TableType
          || target instanceof CLikeType) {
        return false;
      }
    } else if (source instanceof ObjectReferenceType) {
      if (target instanceof XSequenceType
          || target instanceof IntegerType
          || target instanceof StructureType
          || target instanceof TableType
          || target instanceof XStringType) {
        return false;
      }
    } else if (source instanceof XStringType) {
      if (target instanceof CharacterType
          || target instanceof CLikeType
          || target instanceof IntegerType
          || target instanceof StringType
          || target instanceof ObjectReferenceType
          || target instanceof HexType) {
        return false;
      }
    } else if (source instanceof DataReference && target instanceof DataReference) {
      return this.isDataReferenceCompatible(source, target);
    } else if (source instanceof TableType) {
      if (target instanceof TableType && this.isTableKindCompatible(source, target) === false) {
        return false;
      } else if (source.getRowType() instanceof AnyType) {
        // then its a generic table, todo: add top level generic table type?
        return true;
      } else if (target instanceof TableType && target.getRowType() instanceof AnyType) {
        // then its a generic table, todo: add top level generic table type?
        return true;
      } else if (target instanceof TableType) {
        if (this.isGenericInPrimaryKey(target)) {
          return this.isSecondaryKeysCompatible(source, target)
            && this.isAssignableStrict(source.getRowType(), target.getRowType());
        }
        const sourceKeyType = source.getOptions().keyType;
        const targetKeyType = target.getOptions().keyType;
        if (this.isPossiblyEmptyKey(source) && this.isPossiblyEmptyKey(target)) {
          return this.isAssignableStrict(source.getRowType(), target.getRowType());
        }
        if (sourceKeyType !== targetKeyType
            && sourceKeyType !== TableKeyType.user
            && targetKeyType !== TableKeyType.user) {
          return false;
        }
        if (sourceKeyType === TableKeyType.empty && targetKeyType !== TableKeyType.empty
            && !(target.getRowType() instanceof AnyType)) {
          return false;
        }
        if (this.isPrimaryKeyFieldsCompatible(source, target) === false) {
          return false;
        }
        return this.isAssignableStrict(source.getRowType(), target.getRowType());
      } else if (target instanceof UnknownType
          || target instanceof AnyType
          || target instanceof VoidType) {
        return true;
      }
    }
    return this.isAssignable(source, target);
  }

  // a standard, sorted or hashed table only fits a table type of the same kind, generic or not,
  // INDEX TABLE takes standard and sorted tables, ANY TABLE takes all
  private isTableKindCompatible(source: TableType, target: TableType): boolean {
    const sourceAccess = source.getAccessType();
    const targetAccess = target.getAccessType();
    if (sourceAccess === undefined
        || targetAccess === undefined
        || sourceAccess === TableAccessType.any
        || source.isWithHeader()
        || target.isWithHeader()) {
      return true;
    } else if (targetAccess === TableAccessType.any) {
      return true;
    } else if (sourceAccess === TableAccessType.index) {
      // a standard or a sorted table at runtime
      return targetAccess !== TableAccessType.hashed;
    } else if (targetAccess === TableAccessType.index) {
      return sourceAccess !== TableAccessType.hashed;
    }
    return sourceAccess === targetAccess;
  }

  // a standard, index or any table type without a primary key is generic in that key: it takes the default key,
  // the empty key and any key components
  private isGenericInPrimaryKey(type: TableType): boolean {
    const access = type.getAccessType();
    return this.isWithoutPrimaryKey(type)
      && (access === TableAccessType.standard || access === TableAccessType.index || access === TableAccessType.any);
  }

  private isWithoutPrimaryKey(type: TableType): boolean {
    const options = type.getOptions();
    return options.keyType === TableKeyType.user && options.primaryKey?.keyFields.length === 0;
  }

  // the primary keys must have the same components, it does not matter if they are listed or given by the default key;
  // returns true whenever this cannot be decided, the sequence and uniqueness are not checked
  private isPrimaryKeyFieldsCompatible(source: TableType, target: TableType): boolean {
    if (source.isWithHeader() || target.isWithHeader()) {
      return true;
    }
    const sourceFields = this.primaryKeyFields(source);
    const targetFields = this.primaryKeyFields(target);
    if (sourceFields === undefined || targetFields === undefined) {
      return true;
    }
    return sourceFields.size === targetFields.size
      && [...sourceFields].every(f => targetFields.has(f));
  }

  // names of the primary key components in upper case, undefined if not known
  private primaryKeyFields(type: TableType): Set<string> | undefined {
    const options = type.getOptions();
    const row = type.getRowType();
    if (options.keyType === TableKeyType.empty) {
      return new Set();
    } else if (options.keyType === TableKeyType.default) {
      if (row instanceof StructureType) {
        const fields = new Set<string>();
        for (const c of row.getComponents()) {
          const inKey = c.type instanceof StructureType ? undefined : this.hasDefaultKeyComponent(c.type);
          if (inKey === undefined) {
            return undefined;
          } else if (inKey) {
            fields.add(c.name.toUpperCase());
          }
        }
        return fields;
      } else if (this.isUndecidedTyping(row) || row instanceof TableType) {
        return undefined;
      }
      return new Set(["TABLE_LINE"]);
    }

    const fields = (options.primaryKey?.keyFields || []).map(f => f.toUpperCase());
    if (fields.length === 0) {
      return undefined;
    }
    if (row instanceof StructureType) {
      for (const f of fields) {
        // TABLE_LINE, a component of a substructure, or a whole substructure
        const component = row.getComponentByName(f);
        if (component === undefined || component instanceof StructureType) {
          return undefined;
        }
      }
    } else if (this.isUndecidedTyping(row)) {
      return undefined;
    }
    return new Set(fields);
  }

  // the empty key, or a default key without components; also true if the type of a component is not known
  private isPossiblyEmptyKey(type: TableType): boolean {
    const keyType = type.getOptions().keyType;
    if (keyType === TableKeyType.default) {
      const row = type.getRowType();
      // the default key of an elementary or reference row is the whole row, for a row which is a table it is empty
      return (row instanceof StructureType || row instanceof TableType)
        && this.hasDefaultKeyComponent(row) !== true;
    }
    return keyType === TableKeyType.empty;
  }

  // the default key has the character-like and byte-like components, those of substructures included;
  // undefined if it is not known
  private hasDefaultKeyComponent(type: AbstractType | undefined): boolean | undefined {
    if (type instanceof StructureType) {
      const found = type.getComponents().map(c => this.hasDefaultKeyComponent(c.type));
      if (found.includes(true)) {
        return true;
      }
      return found.includes(undefined) ? undefined : false;
    } else if (type instanceof EnumType) {
      return this.hasDefaultKeyComponent(type.getBaseType());
    } else if (type === undefined || type instanceof VoidType || type instanceof UnknownType) {
      return undefined;
    }
    return type instanceof CharacterType
      || type instanceof NumericType
      || type instanceof DateType
      || type instanceof TimeType
      || type instanceof StringType
      || type instanceof HexType
      || type instanceof XStringType;
  }

  // the source needs all secondary keys of the generic target type, it can have more of them
  private isSecondaryKeysCompatible(source: TableType, target: TableType): boolean {
    for (const targetKey of target.getOptions().secondary || []) {
      const sourceKey = source.getOptions().secondary?.find(k => k.name.toUpperCase() === targetKey.name.toUpperCase());
      if (sourceKey === undefined) {
        if (this.isWithoutPrimaryKey(source) || source.isGeneric()) {
          // the table behind a generic type can have further secondary keys
          continue;
        }
        return false;
      } else if (this.isSameKey(sourceKey, targetKey) === false) {
        return false;
      }
    }
    return true;
  }

  private isSameKey(key1: ITableKey, key2: ITableKey): boolean {
    return key1.type === key2.type
      && key1.isUnique === key2.isUnique
      && key1.alias?.toUpperCase() === key2.alias?.toUpperCase()
      && key1.keyFields.join(",").toUpperCase() === key2.keyFields.join(",").toUpperCase();
  }

  // a data reference fits REF TO data, or a reference to the same type, no down cast
  private isDataReferenceCompatible(source: DataReference, target: DataReference): boolean {
    const targetType = target.getType();
    const sourceType = source.getType();
    if (targetType instanceof DataType || targetType instanceof AnyType || target.isGeneric()) {
      return true;
    } else if (sourceType instanceof DataType || sourceType instanceof AnyType) {
      return false;
    }
    return this.isSameType(sourceType, targetType);
  }

  // types of the same kind and technical attributes, structures also with the same component names;
  // returns true whenever this cannot be decided
  private isSameType(source: AbstractType, target: AbstractType): boolean {
    if (source instanceof VoidType || target instanceof VoidType
        || source instanceof UnknownType || target instanceof UnknownType
        || source instanceof AnyType || target instanceof AnyType
        || source.containsVoid() || target.containsVoid()) {
      return true;
    } else if (source.constructor !== target.constructor) {
      return false;
    }

    if ((source instanceof CharacterType && target instanceof CharacterType)
        || (source instanceof HexType && target instanceof HexType)
        || (source instanceof NumericType && target instanceof NumericType)) {
      return source.getLength() === target.getLength();
    } else if (source instanceof PackedType && target instanceof PackedType) {
      return source.getLength() === target.getLength() && source.getDecimals() === target.getDecimals();
    } else if (source instanceof StructureType && target instanceof StructureType) {
      const sourceComponents = source.getComponents();
      const targetComponents = target.getComponents();
      if (sourceComponents.length !== targetComponents.length) {
        return false;
      }
      for (let i = 0; i < sourceComponents.length; i++) {
        if (sourceComponents[i].name.toUpperCase() !== targetComponents[i].name.toUpperCase()
            || this.isSameType(sourceComponents[i].type, targetComponents[i].type) === false) {
          return false;
        }
      }
    } else if (source instanceof TableType && target instanceof TableType) {
      return source.getAccessType() === target.getAccessType()
        && this.isSameType(source.getRowType(), target.getRowType());
    } else if (source instanceof DataReference && target instanceof DataReference) {
      return this.isSameType(source.getType(), target.getType());
    }
    return true;
  }

  /** a data object passed to a by-reference parameter with a complete elementary type must be compatible:
   * the same built-in type, the same length and the same number of decimals. Returns false only for a known
   * mismatch, true whenever this cannot be decided: generic, void or unknown types, structures, tables,
   * references, enumerations, DDIC floating point types and literals */
  public isReferenceCompatibleElementary(source: AbstractType | undefined, target: AbstractType | undefined): boolean {
    const sourceKind = this.elementaryKind(source);
    const targetKind = this.elementaryKind(target);
    if (sourceKind === undefined || targetKind === undefined || sourceKind === targetKind) {
      return true;
    }
    // the DDIC types DF16_DEC, DF34_DEC, D16D, D34D, ... are read as packed and UTCL as c LENGTH 27,
    // so a DDIC type of these two kinds is not compared to a decimal floating point or utclong type
    const ddicPacked = (t: AbstractType | undefined) => t instanceof PackedType && this.isFromDDIC(t);
    const ddicChar = (t: AbstractType | undefined) => t instanceof CharacterType && this.isFromDDIC(t);
    const decfloat = (t: AbstractType | undefined) => t instanceof DecFloat16Type || t instanceof DecFloat34Type;
    if ((ddicPacked(source) && decfloat(target))
        || (ddicPacked(target) && decfloat(source))
        || (ddicChar(source) && target instanceof UTCLongType)
        || (ddicChar(target) && source instanceof UTCLongType)) {
      return true;
    }
    return false;
  }

  /** an operand that is used as it is, without conversion, eg. compared with a key component in FILTER, must be
   * compatible with the target: a data object as in isReferenceCompatibleElementary, a literal by its own type,
   * c of its length, string or i. Returns false only for a known mismatch, true for other operands */
  public isCompatibleOperand(source: ExpressionNode, sourceType: AbstractType | undefined,
                             targetType: AbstractType | undefined, input: SyntaxInput): boolean {
    const constant = source.getChildren().length === 1 ? source.findDirectExpression(Expressions.Constant) : undefined;
    if (constant !== undefined) {
      if (constant.findFirstExpression(Expressions.TextElementString) !== undefined) {
        return true;
      }
      const sourceKind = this.elementaryKind(sourceType, true);
      const targetKind = this.elementaryKind(targetType);
      return sourceKind === undefined || targetKind === undefined || sourceKind === targetKind;
    } else if (this.isDataObject(source, input)) {
      return this.isReferenceCompatibleElementary(sourceType, targetType);
    }
    return true;
  }

  /** a data object assigned to a field symbol with a complete type, by ASSIGN without CASTING or by ASSIGNING of a
   * table row, must fit its typing: elementary types as in isReferenceCompatibleElementary, a structure only fits a
   * structure with the same elementary component types, the component names do not matter. Returns false only for a
   * known mismatch, true whenever this cannot be decided */
  public isFieldSymbolCompatible(source: AbstractType | undefined, target: AbstractType | undefined): boolean {
    return this.isTypingCompatible(source, target, false);
  }

  /** the type a data reference points to must fit the static type of the target data reference: elementary types as
   * in isReferenceCompatibleElementary, structures also with the same component names. A structure of another named
   * type with the same components does not fit either, but that is not checked here, as the name of an alias,
   * "TYPES t2 TYPE t1", is not told apart from the name of a new type. Returns false only for a known mismatch */
  public isDataReferenceTypeCompatible(source: AbstractType | undefined, target: AbstractType | undefined): boolean {
    return this.isTypingCompatible(source, target, true);
  }

  /** two components that are compared without conversion, eg. in USING of CORRESPONDING, must be compatible:
   * the same built-in type, length and decimals, structures of the same elementary component types whatever their
   * names, references of the same static type, no up or down cast. Returns false only for a known mismatch */
  public isComponentCompatible(source: AbstractType | undefined, target: AbstractType | undefined): boolean {
    const sourceCategory = this.typeCategory(source);
    const targetCategory = this.typeCategory(target);
    if (sourceCategory === undefined || targetCategory === undefined) {
      return true;
    } else if (sourceCategory !== targetCategory) {
      return false;
    } else if (source instanceof DataReference && target instanceof DataReference) {
      const isGeneric = (t: DataReference) => t.getType() instanceof DataType || t.getType() instanceof AnyType;
      const isOpen = (t: DataReference) => t.getType() instanceof VoidType || t.getType() instanceof UnknownType;
      if (isOpen(source) || isOpen(target)) {
        return true;
      } else if (isGeneric(source) || isGeneric(target)) {
        return isGeneric(source) === isGeneric(target);
      }
      return this.isDataReferenceTypeCompatible(source.getType(), target.getType());
    } else if (sourceCategory === "object reference") {
      const name = (t: AbstractType | undefined) =>
        t instanceof ObjectReferenceType ? t.getIdentifierName().toUpperCase() : "OBJECT";
      return name(source) === name(target);
    } else if (source instanceof IntegerType && target instanceof IntegerType) {
      return source.getBytes() === target.getBytes();
    }
    return this.isTypingCompatible(source, target, false);
  }

  private typeCategory(type: AbstractType | undefined): string | undefined {
    if (type instanceof DataReference) {
      return "data reference";
    } else if (type instanceof ObjectReferenceType || type instanceof GenericObjectReferenceType) {
      return "object reference";
    } else if (type instanceof StructureType) {
      return "structure";
    } else if (type instanceof TableType) {
      return "table";
    }
    return this.elementaryKind(type) === undefined ? undefined : "elementary";
  }

  private isTypingCompatible(source: AbstractType | undefined, target: AbstractType | undefined, names: boolean): boolean {
    if (source === undefined || target === undefined || this.isUndecidedTyping(source) || this.isUndecidedTyping(target)) {
      return true;
    } else if (source instanceof StructureType && target instanceof StructureType) {
      // an include counts as its components, also with a group name. A nested structure is one component
      const sourceComponents = columns(source);
      const targetComponents = columns(target);
      if (sourceComponents.length !== targetComponents.length) {
        return false;
      }
      for (let i = 0; i < sourceComponents.length; i++) {
        if ((names && sourceComponents[i].name.toUpperCase() !== targetComponents[i].name.toUpperCase())
            || this.isTypingCompatible(sourceComponents[i].type, targetComponents[i].type, names) === false) {
          return false;
        }
      }
      return true;
    } else if (source instanceof StructureType) {
      return this.elementaryKind(target) === undefined;
    } else if (target instanceof StructureType) {
      return this.elementaryKind(source) === undefined;
    }
    return this.isReferenceCompatibleElementary(source, target);
  }

  private isUndecidedTyping(type: AbstractType): boolean {
    return type.isGeneric()
      || type instanceof VoidType
      || type instanceof UnknownType
      || type instanceof AnyType
      || type instanceof DataType
      || type.containsVoid();
  }

  private isFromDDIC(type: AbstractType): boolean {
    return type.getDDICName() !== undefined
      || type.getDescription() !== undefined
      || type.getConversionExit() !== undefined;
  }

  /** the built-in type with its length and decimals, undefined if not a complete elementary type checked here */
  private elementaryKind(type: AbstractType | undefined, literal = false): string | undefined {
    if (type === undefined
        || type.isGeneric() === true
        || (literal === false && type.getAbstractTypeData()?.derivedFromConstant === true)) {
      return undefined;
    } else if (type instanceof CharacterType) {
      return "c" + type.getLength();
    } else if (type instanceof NumericType && !(type instanceof NGenericType)) {
      return "n" + type.getLength();
    } else if (type instanceof HexType) {
      return "x" + type.getLength();
    } else if (type instanceof PackedType) {
      return "p" + type.getLength() + "," + type.getDecimals();
    } else if (type instanceof StringType) {
      return "string";
    } else if (type instanceof XStringType) {
      return "xstring";
    } else if (type instanceof DateType) {
      return "d";
    } else if (type instanceof TimeType) {
      return "t";
    } else if (type instanceof IntegerType) {
      // also INT1 and INT2, so i is not told apart from b and s
      return "i";
    } else if (type instanceof Integer8Type) {
      return "int8";
    } else if (type instanceof FloatType) {
      return "f";
    } else if (type instanceof DecFloat16Type) {
      return "decfloat16";
    } else if (type instanceof DecFloat34Type) {
      return "decfloat34";
    } else if (type instanceof UTCLongType) {
      return "utclong";
    }
    return undefined;
  }

  // character-like arguments of built-in functions must be elementary, flat character-like structures are not allowed,
  // except for the length functions which take a character-like expression position, see acceptsCharacterLikeStructure.
  // An enumerated value is converted to its name, see convertsEnumerated
  public isAssignableBuiltin(source: AbstractType | undefined,
                             target: AbstractType | undefined,
                             node?: ExpressionNode,
                             characterLikeStructure = false,
                             convertsEnumerated = false): boolean {
    if (target instanceof CLikeType && source instanceof EnumType) {
      return convertsEnumerated;
    }
    const structure = source instanceof TableType && source.isWithHeader() ? source.getRowType() : source;
    if (target instanceof CLikeType && structure instanceof StructureType) {
      return characterLikeStructure && (characterLikeLength(structure) !== undefined
        || (structure.containsVoid() && this.possiblyCharacterLikeStructure(structure)));
    }
    // an argument of type i, like off, len or occ of the string functions, is converted to i,
    // and minutes of utclong_add( ) is converted to int8
    if (target instanceof IntegerType || target instanceof Integer8Type) {
      return this.isConvertibleToNumber(source);
    }
    // the argument of xstrlen( ) is not converted, also not a literal with hexadecimal content
    if (target instanceof XSequenceType) {
      return this.isByteLikeOperand(source);
    }
    return this.isAssignableStrict(source, target, node, true);
  }

  private possiblyCharacterLikeStructure(structure: StructureType): boolean {
    return structure.getComponents().every(({type}) => type instanceof VoidType
      || (type instanceof StructureType ? this.possiblyCharacterLikeStructure(type)
        : type instanceof CharacterType || type instanceof NumericType || type instanceof DateType || type instanceof TimeType));
  }

  private isConvertibleToNumber(source: AbstractType | undefined): boolean {
    if (source instanceof TableType) {
      return source.isWithHeader() && this.isConvertibleToNumber(source.getRowType());
    } else if (source instanceof StructureType) {
      return this.isCharLikeStrict(source);
    }
    return !(source instanceof UTCLongType) && !TypeUtils.isReference(source);
  }

  // Typing with the classic STRUCTURE addition, ie. "FORM foo USING bar STRUCTURE zkey",
  // is not a compatibility check but a casting: ABAP only checks the fragment view up to the end of
  // the formal structure, so the actual parameter is allowed to be longer, see fragmentViewCovers.
  // For TABLES parameters the table key is not part of the check at all.
  public isAssignableStructureTyping(source: AbstractType | undefined,
                                     target: AbstractType | undefined,
                                     node?: ExpressionNode): boolean {
    if (source instanceof StructureType && target instanceof StructureType) {
      if (source.containsVoid() || target.containsVoid()) {
        return true;
      }
      const covers = fragmentViewCovers(source, target);
      if (covers !== undefined) {
        return covers;
      }
      // deep, or void or unknown components, compare component by component
      const sourceComponents = source.getComponents();
      const targetComponents = target.getComponents();
      if (sourceComponents.length < targetComponents.length) {
        return false;
      }
      for (let i = 0; i < targetComponents.length; i++) {
        if (this.isAssignableStrict(sourceComponents[i].type, targetComponents[i].type) === false) {
          return false;
        }
      }
      return true;
    } else if (source instanceof TableType && target instanceof TableType) {
      return this.isAssignableStructureTyping(source.getRowType(), target.getRowType());
    } else if (source?.isGeneric() && target instanceof StructureType) {
      // the actual type is only known at runtime, it is checked there
      return true;
    } else if (target instanceof StructureType && (source instanceof CharacterType || source instanceof NumericType
        || source instanceof DateType || source instanceof TimeType)) {
      // an elementary actual must be character-like, the formal structure purely character-like
      if (target.containsVoid()) {
        return this.possiblyCharacterLikeStructure(target);
      }
      const length = characterLikeLength(target);
      const actual = source instanceof DateType ? 8 : source instanceof TimeType ? 6 : source.getLength();
      return length !== undefined && actual >= length;
    } else if (source instanceof IntegerType && target instanceof StructureType) {
      // typing is not a conversion, an integer is never character-like
      return false;
    }

    return this.isAssignableStrict(source, target, node);
  }

  public isAssignable(source: AbstractType | undefined, target: AbstractType | undefined): boolean {
    if (source === undefined || target === undefined) {
      return true;
    }

    if (source instanceof UTCLongType || target instanceof UTCLongType) {
      return this.isUTCLongAssignable(source, target);
    }

    if (this.fitsCharacterStart(source, target) || this.fitsCharacterStart(target, source)) {
      return true;
    }

    const fits = TypeUtils.structureFitsField(source, target) ?? TypeUtils.structureFitsField(target, source);
    if (fits !== undefined) {
      return fits;
    }

    if (target instanceof TableType) {
      if (target.isWithHeader()) {
        return this.isAssignable(source, target.getRowType());
      }
      if (source instanceof VoidType
          || source instanceof AnyType
          || source instanceof DataType
          || source instanceof UnknownType) {
        return true;
      } else if (source instanceof TableType) {
        const targetRowType = target.getRowType();
        const sourceRowType = source.getRowType();
        if (targetRowType instanceof VoidType || targetRowType instanceof AnyType || targetRowType instanceof UnknownType) {
          return true;
        } else if (sourceRowType instanceof VoidType || sourceRowType instanceof AnyType || sourceRowType instanceof UnknownType) {
          return true;
        }
        if (TypeUtils.isDeepLineMismatch(source, target)) {
          return false;
        }
        if (targetRowType instanceof StructureType
            && this.structureContainsString(targetRowType)) {
          if (!(sourceRowType instanceof StructureType)) {
            return false;
          } else if (!this.structureContainsString(sourceRowType)
              && this.structureContainsVoid(sourceRowType) === false) {
            return false;
          }
        } else if (sourceRowType instanceof StructureType
            && this.structureContainsString(sourceRowType)) {
          if (!(targetRowType instanceof StructureType)) {
            return false;
          } else if (!this.structureContainsString(targetRowType)
          && this.structureContainsVoid(targetRowType) === false) {
            return false;
          }
        }
        return true;
      }
      return false;
    } else if (target instanceof ObjectReferenceType && source instanceof ObjectReferenceType) {
      return this.isOOAssignable(source, target);
    } else if (target instanceof ObjectReferenceType
        || target instanceof GenericObjectReferenceType) {
      if (source instanceof ObjectReferenceType
          || source instanceof GenericObjectReferenceType
          || source instanceof VoidType
          || source instanceof DataType
          || source instanceof AnyType
          || source instanceof UnknownType) {
        return true;
      }
      return false;
    } else if (target instanceof DataReference) {
      if (source instanceof DataReference
          || source instanceof VoidType
          || source instanceof DataType
          || source instanceof AnyType
          || source instanceof UnknownType) {
        return true;
      }
      return false;
    } else if (target instanceof StructureType) {
      if (source instanceof TableType && source.isWithHeader()) {
        return this.isAssignable(source.getRowType(), target);
      } else if (source instanceof VoidType
          || source instanceof AnyType
          || source instanceof DataType
          || source instanceof UnknownType) {
        return true;
      } else if (source instanceof StructureType) {
        const targetDeep = this.structureContainsString(target);
        const sourceDeep = this.structureContainsString(source);
        if (targetDeep && !sourceDeep) {
          return false;
        }

        const targetComponents = target.getComponents();
        const sourceComponents = source.getComponents();
        if (targetComponents.length !== sourceComponents.length) {
          if (targetDeep === true || sourceDeep === true) {
            return false;
          }
        }

        for (let i = 0; i < targetComponents.length; i++) {
          if (sourceComponents[i] === undefined) {
            continue;
          }
          // hmm
          if (sourceComponents[i].type instanceof StringType && !(targetComponents[i].type instanceof StringType)) {
            return false;
          } else if (!(sourceComponents[i].type instanceof StringType) && targetComponents[i].type instanceof StringType) {
            return false;
          }
        }

        // flat structures are converted fragment by fragment, undefined for a deep or a void one
        return fragmentViewsMatch(source, target) !== false;
      } else if (target.containsVoid() === true) {
        return true;
      } else if (source instanceof StringType && this.structureContainsString(target)) {
        return false;
      } else if (source instanceof IntegerType
          || source instanceof HexType
          || source instanceof XStringType) {
        // a purely character-like flat structure is handled like a field of type c
        return characterLikeLength(target) !== undefined;
      } else if (this.isCharLike(target) && this.isCharLike(source)) {
        return true;
      }
      return false;
    } else if (target instanceof IntegerType
        || target instanceof CharacterType
        || target instanceof StringType) {
      if (source instanceof TableType && source.isWithHeader() === false) {
        return false;
      } else if ((target instanceof StringType || target instanceof CharacterType)
          && source instanceof StructureType
          && this.isCharLike(source)) {
        if (this.structureContainsString(source) === true) {
          return false;
        }
        return true;
      } else if (source instanceof StructureType) {
        return this.isCharLikeStrict(source);
      } else if (TypeUtils.isReference(source)) {
        return false;
      }
      return true;
    } else if (target instanceof SimpleType) {
      if (source instanceof ObjectReferenceType
          || source instanceof TableType) {
        return false;
      }
    }

    return true;
  }

  /** Conversion and comparison between a structure and an elementary field with a complete type, in a
   * Unicode program. A deep structure does not fit an elementary field. A flat structure which is not
   * purely character-like fits only a field of type c which is not longer than the character-like initial
   * part of the structure. Returns undefined if the rule does not apply: for other types, for a purely
   * character-like structure, which is handled like a field of type c, and for a structure with void or
   * unknown components */
  public static structureFitsField(structure: AbstractType | undefined, field: AbstractType | undefined): boolean | undefined {
    if (!(structure instanceof StructureType)
        || TypeUtils.isElementaryField(field) === false
        || structure.containsVoid()
        || structure.getComponents().some(c => c.type instanceof UnknownType)) {
      return undefined;
    } else if (TypeUtils.isDeep(structure)) {
      return false;
    } else if (characterLikeLength(structure) !== undefined) {
      return undefined;
    }
    const start = characterStartLength(structure);
    if (start === undefined) {
      return undefined;
    }
    return field instanceof CharacterType && field.getLength() <= start;
  }

  // an elementary data type with a complete technical type, not generic
  private static isElementaryField(type: AbstractType | undefined): boolean {
    return type instanceof CharacterType
      || type instanceof StringType
      || type instanceof NumericType
      || type instanceof DateType
      || type instanceof TimeType
      || type instanceof HexType
      || type instanceof XStringType
      || type instanceof IntegerType
      || type instanceof Integer8Type
      || type instanceof PackedType
      || type instanceof FloatType
      || type instanceof FloatingPointType
      || type instanceof DecFloat16Type
      || type instanceof DecFloat34Type;
  }

  // a field of type c can be assigned to and from a flat structure, if it is not longer than the
  // character-like initial part of the structure
  private fitsCharacterStart(field: AbstractType, structure: AbstractType): boolean {
    if (!(field instanceof CharacterType) || !(structure instanceof StructureType)) {
      return false;
    }
    const start = characterStartLength(structure);
    return start !== undefined && field.getLength() <= start;
  }

  // utclong can only be converted to and from character like types
  private isUTCLongAssignable(source: AbstractType, target: AbstractType): boolean {
    if (this.isGenericOrVoid(source) || this.isGenericOrVoid(target)) {
      return true;
    } else if (source instanceof UTCLongType && target instanceof UTCLongType) {
      return true;
    } else if (source instanceof UTCLongType) {
      return this.isTextLike(target);
    }
    return this.isTextLike(source);
  }

  private isGenericOrVoid(type: AbstractType): boolean {
    return type instanceof VoidType
      || type instanceof AnyType
      || type instanceof DataType
      || type instanceof UnknownType;
  }

  private isTextLike(type: AbstractType): boolean {
    return type instanceof CharacterType
      || type instanceof StringType
      || type instanceof CLikeType
      || type instanceof CSequenceType
      || type instanceof CGenericType
      || type instanceof SimpleType;
  }

  // A data object passed to an IMPORTING parameter by reference, with a complete elementary type,
  // must be compatible with it, there is no conversion. An expression, a functional call or a literal
  // is passed as a temporary of the type of the parameter, a parameter passed by value converts.
  // Returns true if an issue was reported.
  public checkReferenceCompatible(
    source: ExpressionNode,
    sourceType: AbstractType | undefined,
    parameter: TypedIdentifier | undefined,
    method: IMethodDefinition | VoidType,
    input: SyntaxInput): boolean {

    if (parameter === undefined
        || method instanceof VoidType
        || method instanceof BuiltInMethod
        || parameter.getMeta().includes(IdentifierMeta.PassByValue)) {
      return false;
    }

    // the type check first, it is cheaper than walking the source and most arguments are compatible
    const targetType = parameter.getType();
    if (this.isReferenceCompatibleElementary(sourceType, targetType) === true
        || this.isDataObject(source, input) === false) {
      return false;
    }

    const message = `The type "${sourceType?.toABAP()}" of "${source.concatTokens()}" is not compatible with the type "${
      targetType.toABAP()}" of "${parameter.getName()}", passed by reference`;
    input.issues.push(syntaxIssue(input, source.getFirstToken(), message));
    return true;
  }

  // a variable, a constant, an attribute, a component or a field symbol, without offset, length, table
  // expression, method call or dynamic component; an inline declared variable is left out, its type is inferred
  private isDataObject(source: ExpressionNode, input: SyntaxInput): boolean {
    if (!(source.get() instanceof Expressions.Source) || source.getChildren().length !== 1) {
      return false;
    }
    const chain = source.getFirstChild();
    if (!(chain instanceof ExpressionNode) || !(chain.get() instanceof Expressions.FieldChain)) {
      return false;
    }
    if (this.hasNonDataObjectPart(chain)) {
      return false;
    }

    const children = chain.getChildren();
    if (children.length === 1) {
      const name = children[0].concatTokens();
      const found = input.scope.findVariable(name);
      if (found === undefined || found.getMeta().includes(IdentifierMeta.InlineDefinition)) {
        return false;
      }
    }
    return true;
  }

  // a table expression, offset, length, method call or a token with a parenthesis, eg. a dynamic component,
  // anywhere below the node, found in one walk
  private hasNonDataObjectPart(node: ExpressionNode): boolean {
    for (const child of node.getChildren()) {
      if (child instanceof TokenNode) {
        if (child.getFirstToken().getStr().includes("(")) {
          return true;
        }
        continue;
      }
      const type = child.get();
      if (type instanceof Expressions.TableExpression
          || type instanceof Expressions.TableBody
          || type instanceof Expressions.FieldOffset
          || type instanceof Expressions.FieldLength
          || type instanceof Expressions.MethodCall
          || this.hasNonDataObjectPart(child)) {
        return true;
      }
    }
    return false;
  }
}
