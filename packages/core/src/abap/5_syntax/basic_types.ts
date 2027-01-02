import {IdentifierMeta, TypedIdentifier} from "../types/_typed_identifier";
import {StatementNode, ExpressionNode} from "../nodes";
import * as Expressions from "../2_statements/expressions";
import * as Statements from "../2_statements/statements";
import * as Types from "../types/basic";
import {AbstractType} from "../types/basic/_abstract_type";
import {ScopeType} from "./_scope_type";
import {ObjectOriented} from "./_object_oriented";
import {ClassConstant} from "../types/class_constant";
import {constantNumber, findConstant, isConstant} from "./_constant_operand";
import {findLikeStart, findOpenStructure, isDefinitionOf} from "./_open_structure";
import {constantComponent, definitionToken, findChainStart} from "./_dashed_variable";
import {Identifier as TokenIdentifier} from "../1_lexer/tokens/identifier";
import {AbstractToken} from "../1_lexer/tokens/abstract_token";
import {StringToken} from "../1_lexer/tokens/string";
import {Dash, InstanceArrow} from "../1_lexer/tokens";
import {INode} from "../nodes/_inode";
import {ReferenceType} from "./_reference";
import {ITableKey, ObjectReferenceType, StructureType, TableAccessType, TableType, VoidType} from "../types/basic";
import {FieldChain} from "./expressions/field_chain";
import {Dynamic} from "./expressions/dynamic";
import {TypeUtils} from "./_type_utils";
import {ComponentName} from "./expressions/component_name";
import {AttributeName} from "./expressions/attribute_name";
import {offsetLengthType} from "./expressions/_substring";
import {ClassDefinition, InterfaceDefinition} from "../types";
import {IClassDefinition} from "../types/_class_definition";
import {IInterfaceDefinition} from "../types/_interface_definition";
import {Field, FieldSub, TypeTableKey} from "../2_statements/expressions";
import {BuiltIn} from "./_builtin";
import {Position} from "../../position";
import {CheckSyntaxKey, SyntaxInput, syntaxIssue} from "./_syntax_input";
import {Constant} from "./expressions/constant";
import {IObjectAndToken} from "../../_iddic_references";
import {releaseAtLeast, releaseText} from "../../version";
import {DDIC} from "../../ddic";
import {cloneType} from "../types/basic/_clone_type";
import {EnumType} from "../types/basic/enum_type";
import {removeEscape} from "../4_file_information/_identifier";

export class BasicTypes {
  /** the constants found by resolveConstant for chains with "->" */
  private static readonly behindReference = new WeakMap<ExpressionNode, TypedIdentifier>();

  private readonly input: SyntaxInput;

  public constructor(input: SyntaxInput) {
    this.input = input;
  }

  public lookupQualifiedName(name: string | undefined): TypedIdentifier | undefined {
// argh, todo, rewrite this entire method, more argh, again argh
    if (name === undefined) {
      return undefined;
    }

    const found = this.input.scope.findType(name);
    if (found) {
      return found;
    }

    if (name.includes("=>")) {
      const split = name.split("=>");
      const ooName = split[0];
      const typeName = split[1];
      const oo = this.input.scope.findObjectDefinition(ooName);
      if (oo) {
        if (typeName.includes("-")) {
          const split = typeName.split("-");
          const subTypeName = split[0];
          const fieldName = split[1];
          const stru = oo.getTypeDefinitions().getByName(subTypeName);
          const struType = stru?.getType();
          if (stru && struType instanceof StructureType) {
            let f = struType.getComponentByName(fieldName);
            if (split[2] && f instanceof StructureType) {
              f = f.getComponentByName(split[2]);
            }
            if (f) {
              return new TypedIdentifier(stru.getToken(), stru.getFilename(), f);
            }
          }
        } else {
          const f = oo.getTypeDefinitions().getByName(typeName);
          if (f) {
            return f;
          }
        }
      }
    } else if (name.includes("-")) {
      const split = name.split("-");
      const typeName = split[0];
      const fieldName = split[1];
      const type = this.input.scope.findType(typeName);
      if (type) {
        const stru = type.getType();
        if (stru instanceof StructureType) {
          let f = stru.getComponentByName(fieldName);
          if (split[2] && f instanceof StructureType) {
            f = f.getComponentByName(split[2]);
          }
          if (f) {
            return new TypedIdentifier(type.getToken(), type.getFilename(), f);
          }
        }
      }
    }

    const lookup = this.input.scope.getDDIC().lookupNoVoid(name);
    const id = lookup?.object?.getIdentifier();
    if (id && lookup?.type) {
      return new TypedIdentifier(id.getToken(), id.getFilename(), lookup.type);
    }

    const builtin = this.input.scope.getDDIC().lookupBuiltinType(name);
    if (builtin) {
      return new TypedIdentifier(new TokenIdentifier(new Position(1, 1), name), BuiltIn.filename, builtin);
    }

    const type = this.input.scope.findTypePoolType(name);
    if (type) {
      return type;
    }

    return undefined;
  }

  /** the generic type of a field symbol typed c, n, x or p without a length */
  private static genericLength(type: AbstractType | undefined): AbstractType | undefined {
    if (type instanceof Types.CharacterType) {
      return Types.CGenericType.get();
    } else if (type instanceof Types.NumericType) {
      return Types.NGenericType.get();
    } else if (type instanceof Types.HexType) {
      return Types.XGenericType.get();
    } else if (type instanceof Types.PackedType) {
      return Types.PGenericType.get();
    }
    return type;
  }

  /** a reference variable that is a component of a data object, eg. "struc-dref->*" or "struc-oref->attr" */
  private isReferenceInComponent(chain: ExpressionNode | StatementNode): boolean {
    return chain.getChildren().some(c => c.getFirstToken().getStr() === "->")
      // table expressions and dynamic components are not possible behind LIKE
      && chain.findDirectExpression(Expressions.TableExpression) === undefined
      && chain.findDirectTokenByText("(") === undefined
      && findLikeStart(chain.getChildren(), this.input.scope).variable !== undefined;
  }

  public resolveLikeName(node: ExpressionNode | StatementNode | undefined, headerLogic = true): AbstractType | undefined {
    if (node === undefined) {
      return undefined;
    }

    let chain = node.findFirstExpression(Expressions.FieldChain);
    if (chain === undefined) {
      chain = node.findFirstExpression(Expressions.TypeName);
    }
    if (chain === undefined) {
      chain = node.findFirstExpression(Expressions.FieldSub);
    }
    if (chain === undefined) {
      chain = node.findFirstExpression(Expressions.SimpleFieldChain);
    }
    if (chain === undefined) {
      chain = node.findFirstExpression(Expressions.SimpleFieldChain2);
    }
    if (chain === undefined) {
      throw new Error("resolveLikeName, chain undefined");
    }

    const fullName = removeEscape(chain.concatTokens());
    let children = [...chain.getChildren()];

    if (children.length === 0) {
      return new Types.UnknownType("Type error, could not resolve \"" + fullName + "\", resolveLikeName1");
    }

    let type: AbstractType | undefined;
    if (children[1]?.getFirstToken().getStr() === "=>"
        || children[1]?.getFirstToken().getStr() === "->"
        || this.isReferenceInComponent(chain)) {
      type = FieldChain.runSyntax(chain, this.input, ReferenceType.TypeReference, false, true);
    } else {
      const name = removeEscape(children[0].getFirstToken().getStr());
      // the name of the variable can contain dashes, eg. "sy-repid"
      const start = findLikeStart(children, this.input.scope);
      const found = start.variable;
      children = children.slice(start.next);

      type = found?.getType();
      if (children.length === 0 && found?.getMeta().includes(IdentifierMeta.GenericLength)) {
        // a field symbol TYPE c, n, x or p without a length is generic, LIKE it gives no complete type
        type = BasicTypes.genericLength(type);
      }

      if (found) {
        this.input.scope.addReference(chain?.getFirstToken(), found, ReferenceType.TypeReference, this.input.filename);
      }

      if (type === undefined) {
        const found = this.input.scope.getDDIC().lookupNoVoid(name);
        if (found !== undefined) {
          const using: IObjectAndToken = {filename: this.input.filename, token: chain.getFirstToken(), object: found.object};
          this.input.scope.getDDICReferences().addUsing(this.input.scope.getParentObj(), using);
        }
        type = found?.type;
      }

      if (type === undefined && this.input.scope.isAnyOO() === false && this.input.scope.getDDIC().inErrorNamespace(name) === false) {
        this.input.scope.addReference(chain.getChildren()[0].getFirstToken(), undefined, ReferenceType.VoidType, this.input.filename);
        return Types.VoidType.get(name);
      }

      while (children.length > 0) {
        const child = children.shift()!;

        if (child.getFirstToken().getStr() === "-") {
          if (type instanceof Types.VoidType) {
            return type;
          }
        } else if (child.concatTokens() === "[]") {
          // the body of the table, with the table kind and all keys
          if (type instanceof Types.TableType && type.isWithHeader()) {
            type = new TableType(type.getRowType(), {...type.getOptions(), withHeader: false});
          }
        } else if (child instanceof ExpressionNode
            && (child.get() instanceof Expressions.FieldOffset || child.get() instanceof Expressions.FieldLength)) {
          // a substring, eg. "SELECT-OPTIONS s FOR wa-field+3(5)", the same checks as for an operand
          type = offsetLengthType(type, child, chain.getChildren(), this.input);
        } else { // field name
          if (type instanceof Types.TableType) {
            type = type.getRowType();
          }
          if (type instanceof Types.StructureType) {
            // component names can contain dashes, eg. "bkpf-belnr", longest match first like the field chain
            const rest = [child, ...children];
            const dashed = ComponentName.findDashed(type, rest, 0);
            if (dashed) {
              type = dashed.type;
              children = rest.slice(dashed.last + 1);
            } else {
              type = type.getComponentByName(child.getFirstToken().getStr());
            }
            if (type === undefined) {
              return new Types.UnknownType("Type error, field not part of structure " + fullName);
            }
          } else if (!(type instanceof Types.VoidType)) {
            return new Types.UnknownType("Type error, field not part of structure " + fullName);
          }
        }
      }

      if (type instanceof Types.VoidType) {
        return type;
      } else if (type instanceof TableType
          && type.isWithHeader()
          && headerLogic === true) {
        type = type.getRowType();
      } else if (type instanceof Types.TableType
          && type.isWithHeader() === true
          && type.getRowType() instanceof Types.VoidType) {
        return type.getRowType();
      }
    }

    if (!type) {
      return new Types.UnknownType("Type error, could not resolve \"" + fullName + "\", resolveLikeName2");
    }

    return type;
  }

  public resolveTypeName(typeName: ExpressionNode | undefined,
                         length?: number, decimals?: number, qualifiedName?: string): AbstractType | undefined {

    if (typeName === undefined) {
      return undefined;
    }

    const chain = this.resolveTypeChain(typeName);
    if (chain) {
      return cloneType(chain, qualifiedName);
    }

    const chainText = removeEscape(typeName.concatTokens()).toUpperCase();
    const f = this.input.scope.getDDIC().lookupBuiltinType(chainText, length, decimals, qualifiedName);
    // a built-in type newer than the configured release does not exist, a local type with the same name is used instead
    const required = f === undefined ? undefined : DDIC.builtinTypeRelease(chainText);
    const tooNew = required !== undefined
      && !releaseAtLeast(this.input.scope.getRelease(), required)
      && !this.input.scope.getOpenABAP();
    if (f !== undefined && tooNew === false) {
      return f;
    }

    const typ = this.input.scope.findType(chainText);
    if (typ) {
      const token = typeName.getFirstToken();

      if (chainText.includes("~")) {
        const name = chainText.split("~")[0];
        const idef = this.input.scope.findInterfaceDefinition(name);
        if (idef) {
          this.input.scope.addReference(token, idef, ReferenceType.ObjectOrientedReference, this.input.filename, {ooType: "INTF", ooName: name});
        }
      }

      this.input.scope.addReference(token, typ, ReferenceType.TypeReference, this.input.filename);
      return cloneType(typ.getType(), qualifiedName);
    }

    const poolType = this.input.scope.findTypePoolType(chainText);
    if (poolType) {
      // record the reference so go to definition works for types defined in a type pool
      this.input.scope.addReference(typeName.getFirstToken(), poolType, ReferenceType.TypeReference, this.input.filename);
      return poolType.getType();
    }

    if (tooNew === true && required !== undefined) {
      const message = `Type ${chainText} requires ${releaseText(required)}`;
      this.input.issues.push(syntaxIssue(this.input, typeName.getFirstToken(), message));
      return VoidType.get(CheckSyntaxKey);
    }

    const ddic = this.input.scope.getDDIC().lookup(chainText);
    if (ddic) {
      this.input.scope.getDDICReferences().addUsing(this.input.scope.getParentObj(),
                                                    {object: ddic.object, token: typeName.getFirstToken(), filename: this.input.filename});
      if (ddic.type instanceof TypedIdentifier) {
        this.input.scope.addReference(typeName.getFirstToken(), ddic.type, ReferenceType.TypeReference, this.input.filename);
      } else if (ddic.type instanceof VoidType) {
        this.input.scope.addReference(typeName.getFirstToken(), undefined, ReferenceType.VoidType, this.input.filename);
      }

      return cloneType(ddic.type, qualifiedName);
    }

    return undefined;
  }

  public simpleType(node: StatementNode | ExpressionNode, qualifiedNamePrefix?: string): TypedIdentifier | undefined {
    let nameExpr = node.findFirstExpression(Expressions.NamespaceSimpleName);
    if (nameExpr === undefined) {
      nameExpr = node.findFirstExpression(Expressions.DefinitionName);
    }
    if (nameExpr === undefined) {
      return undefined;
    }
    const name = definitionToken(nameExpr);

    let qualifiedName: string | undefined = undefined;
    if (node.get() instanceof Statements.Type) {
      if (this.input.scope.isTypePool() === true) {
        qualifiedName = removeEscape(name.getStr());
      } else {
        qualifiedName = (qualifiedNamePrefix || "") + removeEscape(name.getStr());
        if (this.input.scope.getType() === ScopeType.ClassDefinition
            || this.input.scope.getType() === ScopeType.Interface) {
          qualifiedName = this.input.scope.getName() + "=>" + qualifiedName;
        }
      }
    } else if (qualifiedNamePrefix) {
      qualifiedName = qualifiedNamePrefix + qualifiedName;
    }

    const found = this.parseType(node, qualifiedName);
    if (found) {
      return new TypedIdentifier(name, this.input.filename, found);
    }

    return undefined;
  }

  public parseTable(node: ExpressionNode | StatementNode, name?: string): AbstractType | undefined {
    const typename = node.findFirstExpression(Expressions.TypeName) || node.findFirstExpression(Expressions.EntityAssociation);

    const text = node.findFirstExpression(Expressions.TypeTable)?.concatTokens().toUpperCase();
    if (text === undefined) {
      return undefined;
    }

    let type: Types.TableAccessType | undefined = undefined;
    if (text.startsWith("TYPE STANDARD TABLE ")
        || text.startsWith("TYPE TABLE ")
        || text.startsWith("LIKE TABLE ")
        || text.startsWith("LIKE STANDARD TABLE ")) {
      type = TableAccessType.standard;
    } else if (text.startsWith("TYPE SORTED TABLE ")
        || text.startsWith("LIKE SORTED TABLE ")) {
      type = TableAccessType.sorted;
    } else if (text.startsWith("TYPE HASHED TABLE ")
        || text.startsWith("LIKE HASHED TABLE ")) {
      type = TableAccessType.hashed;
    } else if (text.startsWith("TYPE INDEX TABLE OF ")
        || text.startsWith("LIKE INDEX TABLE OF ")) {
      type = TableAccessType.index;
    } else if (text.startsWith("TYPE ANY TABLE OF ")
        || text.startsWith("LIKE ANY TABLE OF ")) {
      type = TableAccessType.any;
    }

    const typeTableKeys = node.findAllExpressions(TypeTableKey);

    const firstKey = typeTableKeys[0];
    const isNamed = firstKey?.findDirectExpression(Field) !== undefined
      && firstKey?.findDirectExpression(Field)?.concatTokens().toUpperCase() !== "PRIMARY_KEY";
    const primaryKey: ITableKey = {
      name: "primary_key",
      type: type || TableAccessType.standard,
      isUnique: isNamed ? false : firstKey?.concatTokens().toUpperCase().includes("WITH UNIQUE ") === true,
      keyFields: [],
    };
    let start = 1;
    if (isNamed === false) {
      const alias = firstKey?.findExpressionAfterToken("ALIAS");
      if (alias !== undefined) {
        primaryKey.alias = alias.concatTokens();
      }
      for (const k of firstKey?.findDirectExpressions(FieldSub) || []) {
        primaryKey.keyFields.push(k.concatTokens().toUpperCase());
      }
    } else {
      start = 0;
    }

    const secondaryKeys: ITableKey[] = [];
    for (let i = start; i < typeTableKeys.length; i++) {
      const row = typeTableKeys[i];
      const name = row.findDirectExpression(Field)?.concatTokens();
      if (name === undefined) {
        continue;
      }

      const secondary: ITableKey = {
        name: name,
        type: row.findDirectTokenByText("SORTED") ? TableAccessType.sorted : TableAccessType.hashed,
        isUnique: row?.concatTokens().toUpperCase().includes("WITH UNIQUE ") === true,
        keyFields: [],
      };

      const alias = row.findExpressionAfterToken("ALIAS");
      if (alias !== undefined) {
        secondary.alias = alias.concatTokens();
      }

      for (const k of row?.findDirectExpressions(FieldSub) || []) {
        secondary.keyFields.push(k.concatTokens().toUpperCase());
      }

      secondaryKeys.push(secondary);
    }

    let keyType = Types.TableKeyType.user;
    if (text.includes(" EMPTY KEY")) {
      keyType = Types.TableKeyType.empty;
    } else if (text.includes(" DEFAULT KEY")) {
      keyType = Types.TableKeyType.default;
    }

    const options: Types.ITableOptions = {
      withHeader: text.includes(" WITH HEADER LINE"),
      keyType: keyType,
      primaryKey: primaryKey,
      secondary: secondaryKeys,
    };

    const initialSize = node.findFirstExpression(Expressions.TypeTable)?.findExpressionAfterToken("SIZE");
    if (initialSize !== undefined) {
      options.initialSize = this.constantInitialSize(initialSize);
    }

    let found: AbstractType | undefined;
    if (text.startsWith("TYPE TABLE OF REF TO ")
        || text.startsWith("TYPE STANDARD TABLE OF REF TO ")
        || text.startsWith("TYPE SORTED TABLE OF REF TO ")
        || text.startsWith("TYPE HASHED TABLE OF REF TO ")
        || text.startsWith("TYPE INDEX TABLE OF REF TO ")
        || text.startsWith("TYPE ANY TABLE OF REF TO ")) {
      found = this.resolveTypeRef(typename);
      if (found) {
        return new Types.TableType(found, options, name);
      }
    } else if (text.startsWith("TYPE TABLE OF ")
        || text.startsWith("TYPE STANDARD TABLE OF ")
        || text.startsWith("TYPE SORTED TABLE OF ")
        || text.startsWith("TYPE HASHED TABLE OF ")
        || text.startsWith("TYPE INDEX TABLE OF ")
        || text.startsWith("TYPE ANY TABLE OF ")) {
      found = this.resolveTypeName(typename);
      if (found) {
        return new Types.TableType(found, options, name);
      }
    } else if (text.startsWith("LIKE TABLE OF ")
        || text.startsWith("LIKE STANDARD TABLE OF ")
        || text.startsWith("LIKE SORTED TABLE OF ")
        || text.startsWith("LIKE HASHED TABLE OF ")
        || text.startsWith("LIKE INDEX TABLE OF ")
        || text.startsWith("LIKE ANY TABLE OF ")) {
      found = this.resolveLikeName(node);
      if (found) {
        return new Types.TableType(found, options, name);
      }
    } else if (text === "TYPE STANDARD TABLE"
        || text === "TYPE SORTED TABLE"
        || text === "TYPE HASHED TABLE"
        || text === "TYPE INDEX TABLE"
        || text === "TYPE ANY TABLE") {
      return new Types.TableType(Types.AnyType.get(), options);
    } else if (text.startsWith("TYPE RANGE OF ")) {
      const sub = node.findFirstExpression(Expressions.TypeName);
      found = this.resolveTypeName(sub);
      if (found === undefined) {
        return new Types.UnknownType("TYPE RANGE OF, could not resolve type");
      }
      const structure = new Types.StructureType([
        {name: "sign", type: new Types.CharacterType(1)},
        {name: "option", type: new Types.CharacterType(2)},
        {name: "low", type: found},
        {name: "high", type: found},
      ]);
      options.primaryKey!.type = TableAccessType.standard;
      // ranges tables always have the standard key
      options.keyType = Types.TableKeyType.default;
      return new Types.TableType(structure, options, name);
    } else if (text.startsWith("LIKE RANGE OF ")) {
      const sub = node.findFirstExpression(Expressions.FieldChain);
      found = this.resolveLikeName(sub);
      if (found === undefined) {
        return new Types.UnknownType("LIKE RANGE OF, could not resolve type");
      }
      const structure = new Types.StructureType([
        {name: "sign", type: new Types.CharacterType(1)},
        {name: "option", type: new Types.CharacterType(2)},
        {name: "low", type: found},
        {name: "high", type: found},
      ], name);
      options.primaryKey!.type = TableAccessType.standard;
      // ranges tables always have the standard key
      options.keyType = Types.TableKeyType.default;
      return new Types.TableType(structure, options);
    } else if (typename && this.isRAPTableFor(text)) {
      return this.rapTableFor(removeEscape(typename.concatTokens()));
    }

    // fallback to old style syntax, OCCURS etc
    return this.parseType(node, name);
  }

  /** type of a RAP derived table type, ie the "TABLE FOR LOCK zentity" part of a type */
  public rapTableFor(entityName: string): AbstractType {
    const ddlsName = this.resolveRAPAlias(this.getRAPBaseEntityName(entityName));
    if (this.input.scope.getDDIC().lookupDDLS(ddlsName)?.type) {
      // derived types are complete standard tables, never generic, with an empty primary key
      return new Types.TableType(VoidType.get("RAP-TODO"), {
        withHeader: false,
        keyType: Types.TableKeyType.empty,
        primaryKey: {name: "primary_key", type: TableAccessType.standard, isUnique: false, keyFields: []},
        secondary: this.rapSecondaryKeys(),
      });
    } else if (this.isRAPDerivedEntityName(entityName)) {
      return Types.VoidType.get(entityName);
    } else if (this.input.scope.getDDIC().inErrorNamespace(ddlsName)) {
      return new Types.UnknownType(`DDLS ${ddlsName} not found`);
    }
    return Types.VoidType.get(entityName);
  }

  public parseType(node: ExpressionNode | StatementNode, qualifiedName?: string): AbstractType | undefined {
    const typeName = node.findFirstExpression(Expressions.TypeName);

    let text = node.findFirstExpression(Expressions.Type)?.concatTokens().toUpperCase();
    if (text === undefined) {
      text = node.findFirstExpression(Expressions.TypeParam)?.concatTokens().toUpperCase();
    }
    if (text === undefined) {
      text = node.findFirstExpression(Expressions.TypeTable)?.concatTokens().toUpperCase();
      if (text?.startsWith("TYPE") === false && text?.startsWith("LIKE") === false) {
        text = "TYPE";
      }
    }
    if (text === undefined) {
      text = node.findFirstExpression(Expressions.TypeStructure)?.concatTokens().toUpperCase();
    }
    if (text === undefined) {
      text = node.findFirstExpression(Expressions.FormParamType)?.concatTokens().toUpperCase();
    }
    if (text === undefined
        && node.get() instanceof Statements.Parameter
        && node.findDirectTokenByText("LIKE")) {
      text = "LIKE " + this.findParameterAddition(node, "LIKE")?.concatTokens();
    }
    if (text === undefined) {
      text = "TYPE";
    }

    const additionIssue = this.checkLengthDecimals(node, text);
    if (additionIssue !== undefined) {
      this.input.issues.push(additionIssue);
      return VoidType.get(CheckSyntaxKey);
    }

    let found: AbstractType | undefined = undefined;
    if (this.isRAPTypeStructure(text)) {
      return Types.VoidType.get(node.findFirstExpression(Expressions.TypeStructure)?.concatTokens());
    } else if (text.startsWith("LIKE LINE OF ")) {
      let name = node.findFirstExpression(Expressions.FieldChain)?.concatTokens();

      let e = node.findFirstExpression(Expressions.Type);
      if (e === undefined) {
        e = node.findFirstExpression(Expressions.FormParamType);
      }
      if (e === undefined) {
        e = node.findFirstExpression(Expressions.FieldChain);
      }
      if (e === undefined) {
        // old style, eg "LIKE LINE OF tab OCCURS 0 WITH HEADER LINE", it is parsed as TypeName
        e = typeName;
        name = typeName && removeEscape(typeName.concatTokens());
      }

      const type = this.resolveLikeName(e, false);

      let row: AbstractType | undefined;
      if (type === undefined) {
        return new Types.UnknownType("Type error, could not resolve \"" + name + "\", parseType");
      } else if (type instanceof Types.TableType) {
        row = type.getRowType();
      } else if (type instanceof Types.VoidType) {
        row = type;
      } else {
        return new Types.UnknownType("Type error, not a table type " + name);
      }

      if (this.isOccurs(node)) {
        return this.occursTable(row, text.includes(" WITH HEADER LINE"), node, qualifiedName);
      }
      return row;
    } else if (text.startsWith("LIKE REF TO ")) {
      const name = node.findFirstExpression(Expressions.FieldChain)?.concatTokens();
      const type = this.resolveLikeName(node.findFirstExpression(Expressions.Type), false);
      if (type === undefined) {
        return new Types.UnknownType("Type error, could not resolve \"" + name + "\", parseType");
      }
      // generic tables are reported via DataReference.isGeneric()
      if (type.isGeneric() === true && !(type instanceof TableType)) {
        throw new Error("LIKE REF TO not possible, \"" + name + "\" is generic");
      }
      return new Types.DataReference(type, name && removeEscape(name));
    } else if (text === "TYPE STANDARD TABLE"
        || text === "TYPE SORTED TABLE"
        || text === "TYPE HASHED TABLE"
        || text === "TYPE INDEX TABLE"
        || text === "TYPE ANY TABLE") {
      // the table kind is kept, the key is left open
      const access = text.split(" ")[1] as TableAccessType;
      return new Types.TableType(Types.AnyType.get(), {
        withHeader: node.concatTokens().toUpperCase().includes("WITH HEADER LINE"),
        keyType: Types.TableKeyType.user,
        primaryKey: {name: "primary_key", type: access, isUnique: false, keyFields: []},
      });
    } else if (text.startsWith("LIKE ")) {
      let sub = node.findFirstExpression(Expressions.Type);
      if (sub === undefined) {
        sub = node.findFirstExpression(Expressions.FormParamType);
      }
      if (sub === undefined) {
        sub = node.findFirstExpression(Expressions.TypeParam);
      }
      if (sub === undefined) {
        sub = node.findFirstExpression(Expressions.TypeName);
      }
      if (sub === undefined && node.get() instanceof Statements.Parameter) {
        // not the first field chain of the statement, DEFAULT can be in front of LIKE
        sub = this.findParameterAddition(node, "LIKE");
        if (sub?.get() instanceof Expressions.Dynamic) {
          this.checkParameterLikeName(sub);
          // the type behind the name is only known at runtime, the parameter itself is a text field of fixed length
          return new Types.CharacterType(132);
        }
      }
      if (sub === undefined) {
        sub = node.findFirstExpression(Expressions.FieldChain);
      }
      found = this.resolveLikeName(sub);

      if (found && this.isOccurs(node)) {
        found = this.occursTable(found, text.includes("WITH HEADER LINE"), node, qualifiedName);
      } else if (text.endsWith(" WITH HEADER LINE") && found instanceof Types.TableType) {
        // the table kind and all keys are kept
        found = new Types.TableType(found.getRowType(), {...found.getOptions(), withHeader: true}, qualifiedName);
      }
    } else if (text.startsWith("TYPE LINE OF ")) {
      const sub = node.findFirstExpression(Expressions.TypeName);
      found = this.resolveTypeName(sub);
      if (found instanceof TypedIdentifier) {
        found = found.getType();
      }
      if (found instanceof Types.TableType) {
        return found.getRowType();
      } else if (found instanceof Types.VoidType) {
        return found;
      } else if (found instanceof Types.UnknownType) {
        return new Types.UnknownType("TYPE LINE OF, unknown type, " + found.getError());
      } else {
        return new Types.UnknownType("TYPE LINE OF, unexpected type, " + found?.constructor.name);
      }
    } else if (text.startsWith("TYPE REF TO ")) {
      found = this.resolveTypeRef(typeName);
    } else if (text.startsWith("TYPE")) {
      const length = this.findLength(node);
      const lengthIssue = this.checkLengthValue(node, typeName, length);
      if (lengthIssue !== undefined) {
        this.input.issues.push(lengthIssue);
        return VoidType.get(CheckSyntaxKey);
      }
      const decimals = this.findDecimals(node);
      if (decimals !== undefined && isNaN(decimals)) {
        return VoidType.get(node.get() instanceof Statements.Parameter ? "PARAMETER-DECIMALS" : "DECIMALS-CONSTANT");
      }
      found = this.resolveTypeName(typeName, length, decimals, qualifiedName);

      const concat = node.concatTokens().toUpperCase();
      if (found && this.isOccurs(node)) {
        found = this.occursTable(found, concat.includes(" WITH HEADER LINE"), node, qualifiedName);
      } else if (found && concat.includes(" WITH HEADER LINE")) {
        if (found instanceof Types.VoidType) {
          found = new Types.TableType(found, {withHeader: true, keyType: Types.TableKeyType.default});
        } else if (!(found instanceof Types.TableType)) {
          throw new Error("WITH HEADER LINE can only be used with internal table");
        } else {
          // the table kind and all keys are kept
          found = new Types.TableType(found.getRowType(), {...found.getOptions(), withHeader: true});
        }
      }

      if (found === undefined && typeName === undefined) {
        found = new Types.CharacterType(length ?? 1, {qualifiedName: qualifiedName}); // fallback
        if (this.isOccurs(node)) {
          found = this.occursTable(found, concat.includes(" WITH HEADER LINE"), node, qualifiedName);
        }
      }
    }

    if (text.includes(" WITH INDICATORS ")) {
      const componentName = node.findFirstExpression(Expressions.Type)
        ?.findDirectExpression(Expressions.ComponentName)?.concatTokens().toUpperCase();
      if (componentName === undefined) {
        throw new Error("parseType, componentName expected");
      }

      if (found instanceof Types.StructureType) {
        const newComponents = [...found.getComponents()];
        newComponents.push({name: componentName, type: Types.VoidType.get("INDICATORStodo")});
        found = new Types.StructureType(newComponents, qualifiedName);
      }
    }

    return found;
  }

/////////////////////

  private isOccurs(node: ExpressionNode | StatementNode): boolean {
    if (node.findDirectTokenByText("OCCURS")) {
      return true;
    } else if (node.findFirstExpression(Expressions.TypeTable)?.findDirectTokenByText("OCCURS")) {
      return true;
    }
    return false;
  }

  /** the table of an OCCURS declaration */
  private occursTable(row: AbstractType, withHeader: boolean, node: ExpressionNode | StatementNode,
                      qualifiedName: string | undefined): Types.TableType {
    return new Types.TableType(row, {withHeader, keyType: Types.TableKeyType.default, initialSize: this.occursSize(node)},
                               qualifiedName);
  }

  /** n of "OCCURS n", undefined when OCCURS is followed by a field, then the value is not known statically */
  private occursSize(node: ExpressionNode | StatementNode): number | undefined {
    const after = node.findExpressionAfterToken("OCCURS")
      ?? node.findFirstExpression(Expressions.TypeTable)?.findExpressionAfterToken("OCCURS");
    if (after?.get() instanceof Expressions.Integer) {
      return parseInt(after.concatTokens(), 10);
    }
    return undefined;
  }

  private getRAPBaseEntityName(name: string): string {
    const association = name.indexOf("\\_");
    const path = name.indexOf("\\\\");
    const action = name.indexOf("~");
    if (association === -1 && path === -1 && action === -1) {
      return name;
    }

    const candidates = [association, path, action].filter(i => i !== -1);
    const splitAt = Math.min(...candidates);
    return name.substring(0, splitAt);
  }

  /** inside a behavior pool the entities are referenced via the aliases defined in the BDEF */
  private resolveRAPAlias(name: string): string {
    return this.input.scope.findBehaviorDefinition()?.findEntityNameByAlias(name) ?? name;
  }

  /** predefined secondary table keys of BDEF derived types, all sorted keys. Which keys exist, and their
   * components, depends on the derived type and the BDEF, eg. "draft" only in draft scenarios and "pid" only
   * with late numbering, so all are added without components. "id" is an alias for "entity", "draft" or "pid" */
  private rapSecondaryKeys(): ITableKey[] {
    return ["entity", "cid", "pid", "draft", "id"].map(name => ({
      name,
      type: TableAccessType.sorted,
      isUnique: false,
      keyFields: [],
    }));
  }

  private isRAPDerivedEntityName(name: string): boolean {
    return name.includes("\\") || name.includes("~");
  }

  private isRAPTableFor(text: string): boolean {
    return text.startsWith("TYPE TABLE FOR ");
  }

  private isRAPTypeStructure(text: string): boolean {
    return text.startsWith("TYPE STRUCTURE FOR ")
      || text.startsWith("TYPE RESPONSE FOR ")
      || text.startsWith("TYPE REQUEST FOR ");
  }

  /** the visibility as text if a TYPES of a class, reached via def, cannot be used from the current code,
   * the TYPES of an interface, also reached via an alias, are public */
  private typeNotVisible(def: IClassDefinition | IInterfaceDefinition, found: TypedIdentifier): string | undefined {
    const helper = new ObjectOriented(this.input.scope);
    const entryOf = (c: IClassDefinition) => c.getTypeDefinitions().getAll().find(e => e.type === found);
    const declaring = helper.findDeclaringClass(def, c => entryOf(c) !== undefined);
    const entry = declaring === undefined ? undefined : entryOf(declaring);
    if (entry === undefined) {
      return undefined;
    }
    return helper.memberNotVisible(entry.visibility, def, declaring, this.input.scope.getEnclosingClassOrDefinitionName());
  }

  // todo, rewrite this method
  private resolveTypeChain(expr: ExpressionNode): AbstractType | undefined {

    const chainText = removeEscape(expr.concatTokens()).toUpperCase();
    if (chainText.includes("-")) {
      // workaround for stuff like "sy-repid"
      const built = this.input.scope.findType(chainText);
      if (built) {
        this.input.scope.addReference(expr.getFirstToken(), built, ReferenceType.TypeReference, this.input.filename);
        return built.getType();
      }
    } else if (chainText.includes("=>") === false && chainText.includes("-") === false) {
      return undefined;
    }

    let className: string | undefined;
    let rest = chainText;
    if (chainText.includes("=>")) {
      const split = chainText.split("=>");
      className = split[0];
      rest = split[1];
    } else if (chainText.includes("->")) {
      const split = chainText.split("->");
      className = split[0];
      rest = split[1];
    }
    const subs = rest.split("-");
    let foundType: AbstractType | undefined;

    if (className && chainText.includes("=>")) {
      const split = chainText.split("=>");
      const className = split[0];

    // the prefix might be itself
      if (isDefinitionOf(this.input.scope, className)) {
        const foundId = findOpenStructure(this.input.scope, "type", subs[0], subs.slice(1))
          ?? this.input.scope.findType(subs[0]);
        foundType = foundId?.getType();
        if (foundType === undefined) {
          return new Types.UnknownType("Could not resolve type " + chainText);
        }
        const token = expr.getChildren()[2]?.getFirstToken();
        if (token) {
          this.input.scope.addReference(token, foundId, ReferenceType.TypeReference, this.input.filename);
        }
      } else if (className === "ME") {
        // me is the reference to the instance, not a class or interface; "me->ty" names the type through it
        return new Types.UnknownType("\"me\" is not a class or interface, \"" + chainText + "\" cannot be resolved");
      } else {
    // lookup in local and global scope
        const obj = this.input.scope.findObjectDefinition(className);
        if (obj === undefined && this.input.scope.getDDIC().inErrorNamespace(className) === false) {
          this.input.scope.addReference(
            expr.getFirstToken(), undefined,
            ReferenceType.ObjectOrientedVoidReference, this.input.filename, {ooName: className.toUpperCase()});
          return Types.VoidType.get(className);
        } else if (obj === undefined) {
          return new Types.UnknownType("Could not resolve top " + className + ", resolveTypeChain");
        }
        const type = obj instanceof ClassDefinition ? "CLAS" : "INTF";

        this.input.scope.addReference(
          expr.getFirstToken(), obj, ReferenceType.ObjectOrientedReference, this.input.filename,
          {ooType: type, ooName: className});

        const byName = new ObjectOriented(this.input.scope).searchTypeName(obj, subs[0]);
        foundType = byName?.getType();
        if (byName === undefined || foundType === undefined) {
          return new Types.UnknownType(subs[0] + " not found in class or interface");
        }
        const notVisible = this.typeNotVisible(obj, byName);
        if (notVisible !== undefined) {
          const message = `Access to ${notVisible} type "${subs[0]}" is not allowed`;
          this.input.issues.push(syntaxIssue(this.input, expr.getFirstToken(), message));
          return Types.VoidType.get(CheckSyntaxKey);
        }

        const token = expr.getChildren()[2]?.getFirstToken();
        if (token) {
          this.input.scope.addReference(token, byName, ReferenceType.TypeReference, this.input.filename);
        }
      }
    } else if (className && chainText.includes("->")) {
      const varVar = this.input.scope.findVariable(className);
      const foo = varVar?.getType();
      if (foo instanceof ObjectReferenceType) {
        const typeName = subs[0];
        let id = foo.getIdentifier();

        if (!(id instanceof ClassDefinition || id instanceof InterfaceDefinition)) {
          const found = this.input.scope.findObjectDefinition(foo.getIdentifierName());
          if (found) {
            id = found;
          } else {
            return new Types.UnknownType(foo.getIdentifierName() + " not found in scope");
          }
        }

        if (id instanceof ClassDefinition || id instanceof InterfaceDefinition) {
          const type = id instanceof ClassDefinition ? "CLAS" : "INTF";
          this.input.scope.addReference(
            expr.getFirstToken(), id, ReferenceType.ObjectOrientedReference, this.input.filename,
            {ooType: type, ooName: id.getName()});
          const open = isDefinitionOf(this.input.scope, id.getName())
            ? findOpenStructure(this.input.scope, "type", typeName, subs.slice(1))
            : undefined;
          const byName = open ?? new ObjectOriented(this.input.scope).searchTypeName(id, typeName);
          foundType = byName?.getType();
          if (byName === undefined || foundType === undefined) {
            return new Types.UnknownType(typeName + " not found in class or interface");
          }
          const token = expr.getChildren()[2]?.getFirstToken();
          if (token) {
            this.input.scope.addReference(token, byName, ReferenceType.TypeReference, this.input.filename);
          }
        } else {
          return new Types.UnknownType("Not an object reference, " + className + ", " + id.constructor.name);
        }
      } else if (foo === undefined) {
        return new Types.UnknownType(className + " not found in scope");
      } else {
        return new Types.UnknownType("Not an object reference, " + className + ", " + foo.constructor.name);
      }
    } else {
      const found = findOpenStructure(this.input.scope, "type", subs[0], subs.slice(1))
        ?? this.input.scope.findType(subs[0]);
      foundType = found?.getType();
      if (foundType === undefined) {
        const typePoolType = this.input.scope.findTypePoolType(subs[0])?.getType();
        if (typePoolType) {
          foundType = typePoolType;
        }

        if (foundType === undefined) {
          const f = this.input.scope.getDDIC().lookupTableOrView(subs[0]);
          this.input.scope.getDDICReferences().addUsing(
            this.input.scope.getParentObj(),
            {object: f.object, filename: this.input.filename, token: expr.getFirstToken()});
          if (f.type instanceof TypedIdentifier) {
            foundType = f.type.getType();
          } else {
            foundType = f.type;
          }
        }

      } else {
        this.input.scope.addReference(expr.getFirstToken(), found, ReferenceType.TypeReference, this.input.filename);
      }
      if (foundType === undefined && this.input.scope.getDDIC().inErrorNamespace(subs[0]) === false) {
        this.input.scope.addReference(expr.getFirstToken(), undefined, ReferenceType.VoidType, this.input.filename);
        return Types.VoidType.get(subs[0]);
      } else if (foundType instanceof Types.VoidType) {
        this.input.scope.addReference(expr.getFirstToken(), undefined, ReferenceType.VoidType, this.input.filename);
        return foundType;
      } else if (foundType === undefined) {
        return new Types.UnknownType("Unknown type " + subs[0]);
      }
    }

    subs.shift();
    while (subs.length > 0) {
      if (foundType instanceof Types.UnknownType
          || foundType instanceof Types.VoidType) {
        return foundType;
      } else if (!(foundType instanceof Types.StructureType)) {
        return new Types.UnknownType("Not a structured type");
      }
      foundType = foundType.getComponentByName(subs[0]);
      if (foundType === undefined) {
        return new Types.UnknownType(`Field "${subs[0]}" not found in structure`);
      }
      subs.shift();
    }

    return foundType;
  }

  /** the constant the chain names, anything else is reported */
  private resolveConstant(expr: ExpressionNode): TypedIdentifier | undefined {
// todo: rewrite this method
    if (!(expr.get() instanceof Expressions.SimpleFieldChain2)) {
      throw new Error("resolveConstant");
    }

    if (this.lastArrow(expr.getChildren()) >= 0) {
      const found = this.resolveConstantBehindReference(expr);
      if (found) {
        BasicTypes.behindReference.set(expr, found);
      } else {
        BasicTypes.behindReference.delete(expr);
      }
      return found;
    }

    const firstNode = expr.getFirstChild()!;
    const firstToken = firstNode.getFirstToken();
    const firstName = removeEscape(firstToken.getStr());
    if (firstNode.get() instanceof Expressions.SourceFieldSymbol) {
      return this.notConstant(expr, firstToken);
    } else if (firstNode.get() instanceof Expressions.SourceField) {
      const found = findChainStart(expr.getChildren(), this.input.scope).variable;
      if (found === undefined) {
        const message = `"${firstName}" not found, findTop`;
        this.input.issues.push(syntaxIssue(this.input, firstToken, message));
        return undefined;
      }
      this.input.scope.addReference(firstToken, found, ReferenceType.DataReadReference, this.input.filename);
      if (isConstant(found, {builtIn: true}) === false) {
        return this.notConstant(expr, firstToken);
      }
      return found;
    } else if (firstNode.get() instanceof Expressions.ClassName
        && isDefinitionOf(this.input.scope, firstName)) {
      const children = expr.getChildren();
      const token = children[2]?.getFirstToken();
      const found = this.input.scope.findVariable(token.getStr());
      if (found === undefined) {
        const message = `"${token.getStr()}" not found, findTop`;
        this.input.issues.push(syntaxIssue(this.input, token, message));
        return undefined;
      }
      // inside its own definition, the same references as for any other class or interface
      this.input.scope.addReference(firstToken, this.input.scope.existsObject(firstName)?.id, ReferenceType.ObjectOrientedReference,
                                    this.input.filename, {ooName: firstName});
      this.input.scope.addReference(token, found, ReferenceType.DataReadReference, this.input.filename);
      if (isConstant(found, {builtIn: true}) === false) {
        return this.notConstant(expr, token);
      }
      return found;
    } else if (firstNode.get() instanceof Expressions.ClassName) {
      const obj = this.input.scope.findObjectDefinition(firstName);
      if (obj === undefined) {
        if (this.input.scope.existsObject(firstName) !== undefined) {
          return undefined;
        } else if (this.input.scope.getDDIC().inErrorNamespace(firstName) === true) {
          throw new Error("resolveConstant, not found: " + firstName);
        } else {
          this.input.scope.addReference(
            firstNode.getFirstToken(), undefined,
            ReferenceType.ObjectOrientedVoidReference, this.input.filename, {ooName: firstName.toUpperCase()});
          return undefined;
        }
      }
      const children = expr.getChildren();
      const token = children[2]?.getFirstToken();
      const attr = token.getStr();
      const c = new ObjectOriented(this.input.scope).searchConstantName(obj, attr);
      if (c instanceof ClassConstant) {
        this.input.scope.addReference(firstToken, obj, ReferenceType.ObjectOrientedReference, this.input.filename, {ooName: obj.getName()});
        this.input.scope.addReference(token, c, ReferenceType.DataReadReference, this.input.filename);
        return c;
      }
      const helper = new ObjectOriented(this.input.scope);
      const attribute = helper.searchAttributeName(obj, attr);
      if (attribute) {
        this.input.scope.addReference(firstToken, obj, ReferenceType.ObjectOrientedReference, this.input.filename, {ooName: obj.getName()});
        this.input.scope.addReference(token, attribute, ReferenceType.DataReadReference, this.input.filename);
        return this.notConstant(expr, token);
      }
      const message = `Attribute or constant "${attr}" not found in "${obj.getName()}"`;
      this.input.issues.push(syntaxIssue(this.input, token, message));
      return undefined;

    } else {
      throw new Error("resolveConstant, unexpected structure");
    }
  }

  /** the index of the last "->", -1 if there is none */
  private lastArrow(children: readonly INode[]): number {
    return children.map(c => c.get() instanceof InstanceArrow).lastIndexOf(true);
  }

  /** the constant behind an object reference, "ref->const" or "lcl=>ref->struc-oref->const", its value is known without
   * an instance. Anything else is reported, also a data reference, which is not possible in a declaration */
  private resolveConstantBehindReference(expr: ExpressionNode): TypedIdentifier | undefined {
    const children = expr.getChildren();
    const last = this.lastArrow(children);
    let arrow = children.findIndex(c => c.get() instanceof InstanceArrow);

    const start = new ExpressionNode(expr.get()).setChildren(children.slice(0, arrow));
    let context = FieldChain.runSyntax(start, this.input, ReferenceType.DataReadReference, false, true);
    while (context instanceof ObjectReferenceType) {
      const name = children[arrow + 1];
      if (arrow === last) {
        const def = this.input.scope.findObjectDefinition(context.getIdentifierName());
        const helper = new ObjectOriented(this.input.scope);
        const constant = helper.searchConstantName(def, name.concatTokens());
        if (constant === undefined && helper.searchAttributeName(def, name.concatTokens()) !== undefined) {
          return this.notConstant(expr, name.getFirstToken());
        }
        // adds the reference, and reports a name that is not found or not visible
        AttributeName.runSyntax(context, name, this.input, ReferenceType.DataReadReference);
        return constant;
      }

      context = AttributeName.runSyntax(context, name, this.input, ReferenceType.DataReadReference);
      arrow += 2;
      while (children[arrow].get() instanceof Dash) {
        const dashed = ComponentName.findDashed(context, children, arrow + 1);
        context = dashed ? dashed.type : ComponentName.runSyntax(context, children[arrow + 1], this.input);
        arrow = (dashed?.last ?? arrow + 1) + 1;
      }
    }
    if (context === undefined || context instanceof VoidType || context instanceof Types.UnknownType) {
      // void, or reported already
      return undefined;
    }
    return this.notConstant(expr, children[arrow].getFirstToken());
  }

  private notConstant(expr: ExpressionNode, token: AbstractToken): undefined {
    const message = `VALUE, ${expr.concatTokens().toLowerCase()} is not a constant`;
    this.input.issues.push(syntaxIssue(this.input, token, message));
    return undefined;
  }

  /** type and value of the constant, or of the component of a structured constant the chain names,
   * undefined if not known */
  private constantComponent(expr: ExpressionNode, constant: TypedIdentifier) {
    const children = expr.getChildren();
    const arrow = this.lastArrow(children);
    if (arrow >= 0) {
      return constantComponent(constant, children, arrow + 2);
    }
    const isClass = children[0].get() instanceof Expressions.ClassName;
    return constantComponent(constant, children, isClass ? 3 : findChainStart(children, this.input.scope).next);
  }

  private resolveTypeRef(chain: ExpressionNode | undefined): AbstractType | undefined {
    if (chain === undefined) {
      return undefined;
    }

    const name = removeEscape(chain.getFirstToken().getStr());
    if (chain.getChildren().length === 1) {
      if (name.toUpperCase() === "OBJECT") {
        return new Types.GenericObjectReferenceType();
      }
      const search = this.input.scope.existsObject(name);
      if (search?.id) {
        this.input.scope.addReference(
          chain.getFirstToken(), search.id, ReferenceType.ObjectOrientedReference, this.input.filename,
          {ooType: search.ooType, ooName: name});
        return new Types.ObjectReferenceType(search.id, {qualifiedName: name, RTTIName: search.RTTIName});
      }
    }

    const found = this.resolveTypeName(chain);
    if (found && found instanceof Types.VoidType) {
      return found;
    } else if (found
        && found.isGeneric() === true
        && !(found instanceof Types.DataType)
        && !(found instanceof Types.TableType)) {
      // "REF TO data" is the only generic type allowed, generic tables are handled elsewhere
      throw new Error(`A generic type cannot be specified after "REF TO"`);
    } else if (found && !(found instanceof Types.UnknownType)) {
      return new Types.DataReference(found);
    } else if (removeEscape(chain.concatTokens()).toUpperCase() === "DATA") {
      return new Types.DataReference(new Types.DataType());
    } else if (found instanceof Types.UnknownType && name.toUpperCase() === "ME") {
      // "REF TO me=>ty", me is not a class or interface whatever the error namespace
      return found;
    }

    if (this.input.scope.isBadiDef(name) === true) {
      return Types.VoidType.get(name);
    }

    if (this.input.scope.getDDIC()?.inErrorNamespace(name) === false) {
      return Types.VoidType.get(name);
    }

    return new Types.UnknownType("REF, unable to resolve " + name);
  }

  public findValue(node: StatementNode | ExpressionNode): string | undefined {
    const val = node.findFirstExpression(Expressions.Value);
    if (val === undefined) {
      throw new Error("VALUE missing in expression");
    }

    if (val.concatTokens().toUpperCase() === "VALUE IS INITIAL") {
      return undefined;
    }

    return this.findConstantValue(val);
  }

  /** the value of the literal or constant in the node, undefined if not known. Reports a chain that is not a constant */
  public findConstantValue(val: ExpressionNode): string | undefined {
    const constant = val.findFirstExpression(Expressions.Constant);
    if (constant) {
      const conc = val.findFirstExpression(Expressions.ConcatenatedConstant);
      if (conc) {
        Constant.checkConcatenatedLength(conc, this.input);
        const first = conc.getFirstToken().getStr().substring(0, 1);
        let result = "";
        for (const token of conc.getAllTokens()) {
          if (!(token instanceof StringToken)) {
            // "&" and text symbols, "'abc'(001)"
            continue;
          } else {
            result += token.getStr().substring(1, token.getStr().length - 1);
          }
        }
        return first + result + first;
      } else {
        Constant.checkNumberLength(constant, this.input);
        return constant.concatTokens();
      }
    }

    const chain = val.findFirstExpression(Expressions.SimpleFieldChain2);
    if (chain) {
// todo, hardcoded for now, should be a generic check that the chain is a constant
      const concat = chain.concatTokens().toUpperCase();
      if (concat === "SY-DATUM" || concat === "SY-UZEIT") {
        const message = "VALUE, " + concat.toLowerCase() + " is not a constant";
        this.input.issues.push(syntaxIssue(this.input, chain.getFirstToken(), message));
        return undefined;
      } else if (concat === "SY-REPID" || concat === "SYST-REPID") {
        // predefined constant in every program, not a SYST component
        return undefined;
      }
      const constant = this.resolveConstant(chain);
      const value = constant ? this.constantComponent(chain, constant).value : undefined;
      return typeof value === "string" ? value : undefined;
    }

    throw new Error("findConstantValue, unexpected");
  }

  /** An enumerated type takes only constants of its own type behind VALUE, and an enumerated constant is the
   *  value of its own type or of a character-like one. "type" is the type of the declared data object */
  public checkEnumValue(node: StatementNode | ExpressionNode, type: AbstractType): void {
    const val = node.findFirstExpression(Expressions.Value);
    if (val === undefined || type instanceof VoidType || type instanceof Types.UnknownType || type.isGeneric()) {
      return;
    }

    const chain = val.findDirectExpression(Expressions.SimpleFieldChain2);
    const literal = val.findDirectExpression(Expressions.Constant);
    if (chain === undefined && literal === undefined) {
      // VALUE IS INITIAL
      return;
    }

    let compatible = true;
    if (chain) {
      const source = this.constantType(chain);
      if (source === undefined || source instanceof VoidType || source instanceof Types.UnknownType) {
        // not found or not a constant, reported by findValue
        return;
      } else if (type instanceof EnumType) {
        compatible = source === type
          || (source instanceof EnumType && source.toABAP().toUpperCase() === type.toABAP().toUpperCase());
      } else if (source instanceof EnumType) {
        compatible = type instanceof Types.CharacterType || type instanceof Types.StringType;
      }
    } else {
      compatible = !(type instanceof EnumType);
    }

    if (compatible === false) {
      const text = (chain ?? literal)!.concatTokens();
      const message = type instanceof EnumType
        ? `VALUE, ${text} is not a constant of the enumerated type ${type.toABAP()}`
        : `VALUE, the enumerated constant ${text} is only compatible with its own type and character-like types`;
      this.input.issues.push(syntaxIssue(this.input, val.getFirstToken(), message));
    }
  }

  /** the type of the constant, or component of a structured one, undefined if it is not found or not a constant */
  private constantType(chain: ExpressionNode): AbstractType | undefined {
    const children = chain.getChildren();
    const isClass = children[0].get() instanceof Expressions.ClassName;
    let found: TypedIdentifier | undefined;
    let next = 3;
    const arrow = this.lastArrow(children);
    if (arrow >= 0) {
      found = BasicTypes.behindReference.get(chain);
      next = arrow + 2;
    } else if (isClass) {
      const className = removeEscape(children[0].concatTokens());
      const attribute = children[2].concatTokens();
      const inside = isDefinitionOf(this.input.scope, className);
      found = inside
        ? this.input.scope.findVariable(attribute)
        : new ObjectOriented(this.input.scope).searchConstantName(this.input.scope.findObjectDefinition(className), attribute);
    } else {
      ({variable: found, next} = findChainStart(children, this.input.scope));
    }
    if (found === undefined || isConstant(found, {builtIn: true}) === false) {
      return undefined;
    }

    return constantComponent(found, children, next).type;
  }

  // the LENGTH and DECIMALS additions of DATA, TYPES, CONSTANTS and STATICS, as a system checks them:
  // LENGTH only with TYPE c, n, x or p, DECIMALS only with TYPE p, also not without a TYPE addition,
  // a named type cannot be given a length either. With LIKE, a system ignores LENGTH and rejects DECIMALS
  private checkLengthDecimals(node: StatementNode | ExpressionNode, text: string) {
    const length = node.findDirectExpression(Expressions.Length);
    const decimals = node.findDirectExpression(Expressions.Decimals);
    const fieldLength = node.get() instanceof Statements.Parameter
      ? undefined : node.findDirectExpression(Expressions.ConstantFieldLength);
    if (length === undefined && decimals === undefined && fieldLength === undefined) {
      return undefined;
    } else if (text.startsWith("LIKE")) {
      if (decimals === undefined && fieldLength === undefined) {
        return undefined;
      }
      const message = "When referencing another field (with LIKE), type and length cannot be changed";
      return syntaxIssue(this.input, (decimals ?? node).getFirstToken(), message);
    }
    if (fieldLength !== undefined) {
      const fieldLengthIssue = this.checkFieldLength(node, text);
      if (fieldLengthIssue !== undefined) {
        return fieldLengthIssue;
      }
    }
    const builtin = text.startsWith("TYPE") ? removeEscape(text.substring(4).trim()) : "";
    if (length !== undefined && ["C", "N", "X", "P"].includes(builtin) === false) {
      return syntaxIssue(this.input, length.getFirstToken(), "\"LENGTH\" can only be specified for types C, N, X, or P");
    } else if (decimals !== undefined && builtin !== "P") {
      return syntaxIssue(this.input, decimals.getFirstToken(), "\"DECIMALS\" can be specified only for type P");
    }
    return undefined;
  }

  // the length in brackets, "DATA foo(8) TYPE d", as a system checks it: c, n, x and p take any length,
  // d, t and f only their own length, i any length. Their allowed lengths are ignored with a warning,
  // which is an error in classes and interfaces. Any other type is an error
  private checkFieldLength(node: StatementNode | ExpressionNode, text: string) {
    const typeNameExpression = node.findFirstExpression(Expressions.TypeName);
    const typeName = removeEscape(typeNameExpression?.concatTokens() ?? "").toUpperCase();
    if (typeNameExpression === undefined
        || text.includes(" REF TO ")
        || ["C", "N", "X", "P"].includes(typeName)) {
      return undefined;
    }

    const token = typeNameExpression.getFirstToken();
    const ownLength: {[type: string]: number} = {"D": 8, "T": 6, "F": 8};
    if (ownLength[typeName] !== undefined) {
      const length = this.findLength(node);
      if (length !== undefined && length !== ownLength[typeName]) {
        const message = "Type \"" + typeName + "\" can only have the specified length \"" + ownLength[typeName] + "\" or no length specified at all";
        return syntaxIssue(this.input, token, message);
      }
    }
    if ((ownLength[typeName] !== undefined || typeName === "I") && this.input.scope.isAnyOO() === false) {
      return undefined;
    }
    return syntaxIssue(this.input, token, "Lengths specified in combination with type \"" + typeName + "\" are ignored");
  }

  // the length has to be a number, and one the type can have
  private checkLengthValue(node: StatementNode | ExpressionNode, typeName: ExpressionNode | undefined, length: number | undefined) {
    const type = typeName === undefined ? "C" : removeEscape(typeName.concatTokens()).toUpperCase();
    const maxLength: {[type: string]: number} = {"C": 262143, "N": 262143, "X": 524287, "P": 16, "I": 524287};
    const max = maxLength[type];
    const operand = this.findLengthOperand(node);
    if (length === undefined || max === undefined || operand === undefined) {
      return undefined;
    } else if (isNaN(length)) {
      return syntaxIssue(this.input, operand.getFirstToken(), `LENGTH, ${operand.concatTokens()} is not a numeric constant`);
    } else if (length < 1 || length > max) {
      return syntaxIssue(this.input, operand.getFirstToken(), `The length of type "${type}" must be from 1 to ${max}`);
    }
    return undefined;
  }

  /** the decimals, NaN if their value is not known or not valid, undefined if there are none */
  private findDecimals(node: StatementNode | ExpressionNode): number | undefined {
    const operand = node.findDirectExpression(Expressions.Decimals)?.getLastChild();
    if (operand instanceof ExpressionNode) {
      return this.constantDecimals(operand);
    }

    if (node.get() instanceof Statements.Parameter) {
      // PARAMETERS spells it seq("DECIMALS", SimpleSource3) instead of the Decimals expression
      const source = this.findParameterAddition(node, "DECIMALS");
      // more than 14 are cut to 14
      return source ? Math.min(this.parameterDecimals(source), 14) : undefined;
    }

    return undefined;
  }

  /** DECIMALS of everything but PARAMETERS takes a literal or constant that contains only digits, no sign.
   * NaN if it does not, which is reported, or if the value of the constant is not known */
  private constantDecimals(operand: ExpressionNode): number {
    let text = this.constantText(operand);
    if (text === undefined) {
      return NaN;
    } else if (text === "" && !(operand.get() instanceof Expressions.SimpleFieldChain2)) {
      // an empty literal stands for 0
      text = "0";
    }

    if (/^\d+$/.test(text) === false) {
      const message = `DECIMALS, ${operand.concatTokens()} is not an unsigned numeric constant`;
      this.input.issues.push(syntaxIssue(this.input, operand.getFirstToken(), message));
      return NaN;
    }
    return parseInt(text, 10);
  }

  /** INITIAL SIZE takes a literal or constant that contains only digits, no sign, an empty one stands for 0.
   * undefined if it does not, which is reported, or if the value of the constant is not known */
  private constantInitialSize(operand: ExpressionNode): number | undefined {
    const text = this.constantText(operand);
    if (text === undefined) {
      return undefined;
    } else if (/^\d*$/.test(text) === false) {
      const message = `INITIAL SIZE, ${operand.concatTokens()} is not an unsigned numeric constant`;
      this.input.issues.push(syntaxIssue(this.input, operand.getFirstToken(), message));
      return undefined;
    }
    return text === "" ? 0 : parseInt(text, 10);
  }

  /** the content of a literal, or of the constant the chain names, without quotes. The name for a structure, which has no
   * single value. undefined if the chain is not a constant, which is reported, or if its value is not known */
  private constantText(operand: ExpressionNode): string | undefined {
    if (!(operand.get() instanceof Expressions.SimpleFieldChain2)) {
      // literals joined by & are one literal
      return operand.getAllTokens()
        .filter(t => t.getStr() !== "&")
        .map(t => t.getStr().replace(/^(['`])(.*)\1$/, "$2"))
        .join("");
    }

    const constant = this.resolveConstant(operand);
    if (constant === undefined) {
      return undefined;
    }
    const {type, value} = this.constantComponent(operand, constant);
    if (type instanceof Types.StructureType) {
      return operand.concatTokens();
    } else if (typeof value !== "string" || type === undefined || type instanceof VoidType || type instanceof Types.UnknownType) {
      return undefined;
    }
    return value.replace(/^(['`])(.*)\1$/, "$2");
  }

  /** PARAMETERS takes any literal or data object behind DECIMALS, but only the digits of a literal
   * or constant count, everything else stands for 0. NaN if the value is not known */
  private parameterDecimals(source: ExpressionNode): number {
    const literal = source.findDirectExpression(Expressions.Constant);
    if (literal) {
      if (literal.findFirstExpression(Expressions.TextElementString)) {
        return 0;
      }
      const text = literal.getAllTokens()
        .filter(t => t.getStr() !== "&")
        .map(t => t.getStr().replace(/^(['`])(.*)\1$/, "$2"))
        .join("");
      return /^\d+$/.test(text) ? parseInt(text, 10) : 0;
    }

    const chain = source.findDirectExpression(Expressions.FieldChain);
    if (chain === undefined) {
      return 0;
    }

    const first = chain.getFirstChild()!;
    const isClass = first.get() instanceof Expressions.ClassName;
    const constant = findConstant(chain, this.input);
    if (isClass) {
      const className = removeEscape(first.concatTokens());
      const def = this.input.scope.findObjectDefinition(className);
      if (def === undefined) {
        if (this.input.scope.getDDIC().inErrorNamespace(className) === false) {
          this.input.scope.addReference(first.getFirstToken(), undefined, ReferenceType.ObjectOrientedVoidReference,
                                        this.input.filename, {ooName: className.toUpperCase()});
        }
        return NaN;
      }
      this.input.scope.addReference(first.getFirstToken(), def, ReferenceType.ObjectOrientedReference,
                                    this.input.filename, {ooName: def.getName()});
    }

    const name = isClass ? chain.getChildren()[2] : first;
    const found = constant ?? (isClass ? undefined : this.input.scope.findVariable(name.concatTokens()));
    if (found) {
      this.input.scope.addReference(name.getFirstToken(), found, ReferenceType.DataReadReference, this.input.filename);
    }

    const notWhole = chain.getChildren().some(c => c.get() instanceof Expressions.FieldOffset
      || c.get() instanceof Expressions.FieldLength);
    if (constant === undefined || notWhole) {
      return 0;
    }

    const {value} = this.constantComponent(chain, constant);
    if (typeof value !== "string") {
      return NaN;
    }
    // the digits of eg. a byte-like constant are not its value
    return /^(['`]?)\d+\1$/.test(value) ? constantNumber(chain, this.input) ?? NaN : 0;
  }

  /** the name in "PARAMETERS p LIKE (name)", a character literal or a flat character-like data object without a length */
  private checkParameterLikeName(dynamic: ExpressionNode): void {
    const chain = dynamic.findDirectExpression(Expressions.FieldChain);
    const constant = dynamic.findDirectExpression(Expressions.Constant);
    const name = dynamic.getChildren().slice(1, -1).map(c => c.concatTokens()).join("");
    Dynamic.checkNotEscaped(dynamic, this.input);

    if (/^text-\w{3}$/i.test(name)) {
      return; // a text symbol, also with a structure "text", it is parsed as a field chain
    }

    let type: AbstractType | undefined = undefined; // a number with a sign, "(-1)"
    if (chain !== undefined) {
      type = TypeUtils.withoutHeader(Dynamic.runSyntax(dynamic, this.input, true));
    } else if (constant !== undefined) {
      type = Constant.runSyntax(constant, this.input);
    }

    let message: string | undefined = undefined;
    if (chain?.findDirectExpression(Expressions.FieldLength) || constant?.findDirectExpression(Expressions.ConcatenatedConstant)) {
      message = `"${name}" is not possible in parentheses, only a name or a literal`;
    } else if (type === undefined
        || type instanceof Types.NumericGenericType
        || new TypeUtils(this.input.scope).isFlatCharLike(type) === false) {
      message = `"${name}" cannot hold a name, a flat character-like field or literal is expected in parentheses`;
    }
    if (message !== undefined) {
      this.input.issues.push(syntaxIssue(this.input, dynamic.getFirstToken(), message));
    }
  }

  // finds the expression following a direct keyword token, "VISIBLE LENGTH" is not "LENGTH"
  private findParameterAddition(node: StatementNode | ExpressionNode, keyword: string): ExpressionNode | undefined {
    const children = node.getChildren();
    for (let i = 0; i < children.length - 1; i++) {
      const child = children[i];
      const next = children[i + 1];
      if (child instanceof ExpressionNode
          || child.getFirstToken().getStr().toUpperCase() !== keyword
          || children[i - 1]?.getFirstToken().getStr().toUpperCase() === "VISIBLE") {
        continue;
      }
      return next instanceof ExpressionNode ? next : undefined;
    }
    return undefined;
  }

  /** the integer, literal or constant that gives the length, in brackets or behind LENGTH */
  private findLengthOperand(node: StatementNode | ExpressionNode): ExpressionNode | undefined {
    const val = node.findFirstExpression(Expressions.Length);
    const flen = node.findFirstExpression(Expressions.ConstantFieldLength);

    if (val && flen) {
      throw new Error("Only specify length once");
    }

    const found = flen ?? val;
    if (found === undefined) {
      // PARAMETERS spells it seq("LENGTH", Constant) instead of the Length expression
      return node.get() instanceof Statements.Parameter ? this.findParameterAddition(node, "LENGTH") : undefined;
    }
    return found.findDirectExpression(Expressions.Integer)
      ?? found.findDirectExpression(Expressions.ConcatenatedConstant)
      ?? found.findDirectExpression(Expressions.ConstantString)
      ?? found.findDirectExpression(Expressions.SimpleFieldChain2);
  }

  /** the length, NaN if the operand is not a number, undefined if there is no length or it is not known */
  private findLength(node: StatementNode | ExpressionNode): number | undefined {
    const operand = this.findLengthOperand(node);
    if (operand === undefined) {
      return undefined;
    } else if (!(operand.get() instanceof Expressions.SimpleFieldChain2)) {
      // literals joined by & are one literal, an empty literal stands for 0
      const text = operand.getAllTokens()
        .filter(t => t.getStr() !== "&")
        .map(t => t.getStr().replace(/^(['`])(.*)\1$/, "$2"))
        .join("");
      return text === "" ? 0 : this.parseLength(text);
    }

    const constant = this.resolveConstant(operand);
    if (constant === undefined) {
      return undefined;
    }
    const {type, value} = this.constantComponent(operand, constant);
    if (type instanceof Types.StructureType) {
      return NaN;
    } else if (typeof value !== "string" || type === undefined || type instanceof VoidType || type instanceof Types.UnknownType) {
      return undefined;
    }
    return this.parseLength(value);
  }

  /** only digits, with or without a sign in front, are a number here, whatever the type of the constant is */
  private parseLength(text: string): number {
    const content = text.replace(/^(['`])(.*)\1$/, "$2");
    return /^[+-]?\d+$/.test(content) ? parseInt(content, 10) : NaN;
  }

}
