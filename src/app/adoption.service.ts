import { Injectable } from '@angular/core';
import { createPetPawSupabaseClient } from './supabase-client';

@Injectable({
  providedIn: 'root',
})
export class AdoptionService {
  private readonly supabase = createPetPawSupabaseClient();

  async submitAdoptionRequest(petId: number, message: string): Promise<void> {
    const { data: authData, error: authError } = await this.supabase.auth.getUser();

    if (authError || !authData.user) {
      throw new Error('Debes iniciar sesion para continuar.');
    }

    const normalizedMessage = String(message).trim();

    if (!normalizedMessage) {
      throw new Error('Escribe un mensaje antes de enviar la solicitud.');
    }

    const { data: insertedRequest, error: requestError } = await this.supabase
      .from('adoption_requests')
      .insert({
        user_id: authData.user.id,
        pet_id: petId,
        message: normalizedMessage,
        status: 'en_espera',
      })
      .select('id')
      .single();

    if (requestError) {
      throw requestError;
    }

    const { data: sessionData, error: sessionError } = await this.supabase.auth.getSession();

    if (sessionError) {
      throw sessionError;
    }

    const accessToken = sessionData.session?.access_token;

    if (!accessToken) {
      throw new Error('No se ha encontrado una sesion valida para enviar la solicitud.');
    }

    const { error: functionError } = await this.supabase.functions.invoke(
      'send-adoption-request-email',
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
        body: {
          adoptionRequestId: insertedRequest.id,
        },
      }
    );

    if (functionError) {
      throw functionError;
    }
  }
}
