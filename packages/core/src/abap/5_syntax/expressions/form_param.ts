import {ExpressionNode} from "../../nodes";
import {TypedIdentifier, IdentifierMeta} from "../../types/_typed_identifier";
import {AnyType, CGenericType, CharacterType, HexType, NGenericType, NumericType, PackedType, PGenericType, UnknownType, XGenericType} from "../../types/basic";
import {ConstantFieldLength, FormParamName, Length, SimpleFieldChain, TypeName} from "../../2_statements/expressions";
import {BasicTypes} from "../basic_types";
import {findChainStart} from "../_dashed_variable";
import {AbstractType} from "../../types/basic/_abstract_type";
import {SyntaxInput} from "../_syntax_input";
import {AssertError} from "../assert_error";
import {Identifier} from "../../1_lexer/tokens";
import {removeEscape} from "../../4_file_information/_identifier";

export class FormParam {
  public static runSyntax(node: ExpressionNode, input: SyntaxInput): TypedIdentifier {
    const formParamName = node.findFirstExpression(FormParamName);
    if (formParamName === undefined) {
      throw new AssertError("FormParam, could not find FormParamName");
    }
    let nameToken = formParamName.getFirstToken();
    if (formParamName.getChildren().length > 1) {
      nameToken = new Identifier(nameToken.getStart(), formParamName.concatTokens());
    }

    if (node.findDirectTokenByText("STRUCTURE") && nameToken) {
      // STRUCTURES typing
      const chain = node.findDirectExpression(SimpleFieldChain);
      const typeName = chain && removeEscape(chain.getFirstToken().getStr());
      let type: AbstractType | TypedIdentifier | undefined;
      if (chain && typeName) {
        type = input.scope.findType(typeName)?.getType();
        if (type === undefined && findChainStart(chain.getChildren(), input.scope).variable) {
          // STRUCTURE can also refer to a program-local data object, a table with header line refers to its header line
          type = new BasicTypes(input).resolveLikeName(chain);
        }
        if (type === undefined) {
          type = input.scope.getDDIC().lookupTableOrView(typeName).type;
        }
      } else {
        type = new UnknownType("todo, FORM STRUCTURES typing");
      }
      return new TypedIdentifier(nameToken, input.filename, type,
                                 [IdentifierMeta.FormParameter, IdentifierMeta.FormParameterStructure]);
    }



    if (node.getChildren().length === 1 && nameToken) {
      // untyped FORM parameter
      return new TypedIdentifier(nameToken, input.filename, AnyType.get(), [IdentifierMeta.FormParameter]);
    }

    let bfound = new BasicTypes(input).parseType(node);
    const typeName = removeEscape(node.findFirstExpression(TypeName)?.concatTokens() ?? "").toUpperCase();
    const hasExplicitLength = node.findFirstExpression(Length) !== undefined
      || node.findFirstExpression(ConstantFieldLength) !== undefined;
    // the length cannot be specified for FORM parameters, so these types are generic
    if (hasExplicitLength === false) {
      if (typeName === "C" && bfound instanceof CharacterType) {
        bfound = CGenericType.get();
      } else if (typeName === "X" && bfound instanceof HexType) {
        bfound = XGenericType.get();
      } else if (typeName === "P" && bfound instanceof PackedType) {
        bfound = PGenericType.get();
      } else if (typeName === "N" && bfound instanceof NumericType) {
        bfound = NGenericType.get();
      }
    }

    if (nameToken && bfound) {
      return new TypedIdentifier(nameToken, input.filename, bfound, [IdentifierMeta.FormParameter]);
    }

    if (nameToken) {
      return new TypedIdentifier(nameToken, input.filename, new UnknownType("FormParam, todo"), [IdentifierMeta.FormParameter]);
    }

    throw new AssertError("FormParam, unexpected node");
  }
}
