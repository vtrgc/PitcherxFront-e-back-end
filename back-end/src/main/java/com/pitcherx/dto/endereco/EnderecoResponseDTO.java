package com.pitcherx.dto.endereco;


public record EnderecoResponseDTO(
		Long idEndereco,
		String cep,
		String uf,
		String bairro,
		String logradouro,
		String complemento,
		Integer numeroCasa,
		Long usuarioId,
		// Pública (aparece no perfil como "Cidade, UF"); null nos endereços salvos antes dela.
		String cidade
		) {

}
